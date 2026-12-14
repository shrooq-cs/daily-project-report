import base64
import json
import re
import time
from io import BytesIO

import arabic_reshaper
from bidi.algorithm import get_display
from dotenv import load_dotenv
from flask import Flask, request, jsonify, send_file
from google import genai
from PIL import Image, ImageOps
from pydantic import BaseModel
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

load_dotenv()
client = genai.Client()
MODEL = "gemini-3.8-flash"
app = Flask(__name__, static_folder="web", static_url_path="")
pdfmetrics.registerFont(TTFont("Arabic", "C:/Windows/Fonts/arial.ttf"))


# ---------- الذكاء الاصطناعي ----------
# جديد: شكل الرد المطلوب (Structured output)
class Sentence(BaseModel):
    text: str    # الجملة الرسمية
    source: str  # العبارة المنقولة حرفياً من الملاحظات


class Report(BaseModel):
    sentences: list[Sentence]


def ask_model(prompt, config=None):
    for attempt in range(4):  # أربع محاولات
        try:
            return client.models.generate_content(model=MODEL, contents=prompt, config=config)
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3)


# جديد: توحيد الحروف قبل المقارنة
def normalize(text):
    text = re.sub(r"[\u064B-\u065F\u0640]", "", text)
    text = text.translate(str.maketrans("أإآىة٠١٢٣٤٥٦٧٨٩", "اااي" "ه" "0123456789"))
    return " ".join(re.sub(r"[^\w\s]", " ", text).split())


# جديد: فحص أن كل جملة لها أصل في الملاحظات
def check_report(sentences, notes):
    clean = normalize(notes)
    numbers = set(re.findall(r"\d+", clean))
    warnings = []
    for s in sentences:
        source = normalize(s.source)
        new_numbers = set(re.findall(r"\d+", normalize(s.text))) - numbers
        if not source or source not in clean or new_numbers:
            warnings.append(s.text)
    return warnings


def make_report(notes):
    prompt = f"""
أنت مساعد متخصص في إعداد التقارير الهندسية الرسمية لشركة مقاولات.
حوّل ملاحظات المهندس إلى تقرير يومي رسمي بالعربية الفصحى، مقسماً إلى جمل مترابطة.

التعليمات:
- صحح الأخطاء واستخدم لغة هندسية واضحة، واربط الأحداث منطقياً.
- لا تحوّلها إلى نقاط أو تعداد، وحافظ على تعداد المهندس إن وُجد.
- لا تضف أي معلومة أو تاريخ أو وقت أو اسم غير موجود، واحتفظ بكل المعلومات.
- اكتب الأرقام كما وردت.
- في source انسخ حرفياً العبارة التي استندت إليها الجملة من الملاحظات.

ملاحظات المهندس:
{notes}
"""
    response = ask_model(prompt, {"response_mime_type": "application/json", "response_schema": Report})
    sentences = Report(**json.loads(response.text)).sentences
    warnings = check_report(sentences, notes)
    if warnings:
        app.logger.warning("Needs review: %s", warnings)
    return {"title": "التقرير اليومي", "points": [" ".join(s.text for s in sentences)], "warnings": warnings}


# ---------- أدوات PDF ----------
def arabic_text(text):
    return get_display(arabic_reshaper.reshape(str(text)))


def check_page(pdf, y, required_space=70):
    if y < required_space:
        pdf.showPage()
        return A4[1] - 60
    return y


def split_lines(text, max_width, size):
    lines, current = [], ""
    for word in str(text).split():
        test = (current + " " + word).strip()
        if current and pdfmetrics.stringWidth(arabic_text(test), "Arabic", size) > max_width:
            lines.append(current)
            current = word
        else:
            current = test
    return lines + [current]


def draw_text(pdf, text, x, y, max_width, size=12):
    for paragraph in str(text).split("\n"):
        for line in split_lines(paragraph, max_width, size):
            if line:
                y = check_page(pdf, y)
                pdf.setFont("Arabic", size)
                pdf.drawRightString(x, y, arabic_text(line))
                y -= size + 9
        y -= 7
    return y


def draw_box(pdf, lines, x, top, w, h, size=11, shade=False, center=True):
    pdf.setLineWidth(0.8)
    pdf.setStrokeColor(colors.black)
    pdf.setFillColor(colors.HexColor("#E8E8E8") if shade else colors.white)
    pdf.rect(x, top - h, w, h, fill=1, stroke=1)
    pdf.setFillColor(colors.black)
    pdf.setFont("Arabic", size)
    y = top - size - 6
    for line in lines:
        if center:
            pdf.drawCentredString(x + w / 2, y, arabic_text(line))
        else:
            pdf.drawRightString(x + w - 8, y, arabic_text(line))
        y -= size + 5


def draw_header(pdf, width, height, name, name_en, logo, shape):
    gold = colors.HexColor("#C49A45")
    pdf.setFillColor(colors.HexColor("#142E50"))
    pdf.rect(0, height - 105, width, 105, fill=1, stroke=0)
    pdf.setStrokeColor(gold)
    pdf.setLineWidth(3)
    x, y = width - 94, height - 81  # زاوية إطار الشعار
    if shape == "circle":
        pdf.circle(width - 65, height - 52, 29, stroke=1, fill=0)
    elif shape == "rounded":
        pdf.roundRect(x, y, 58, 58, 10, stroke=1, fill=0)
    elif shape == "square":
        pdf.rect(x, y, 58, 58, stroke=1, fill=0)
    if logo:  # شعار مرفوع من الصفحة
        picture = Image.open(BytesIO(base64.b64decode(logo.split(",", 1)[1])))
        pdf.drawImage(ImageReader(picture), width - 85, height - 72, 40, 40,
                      preserveAspectRatio=True, mask="auto")
    else:  # بدون شعار نكتب أول كلمة من الاسم
        pdf.setFillColor(gold)
        pdf.setFont("Arabic", 13)
        word = name.replace("شركة", "").split()
        pdf.drawCentredString(width - 65, height - 57, arabic_text(word[0] if word else name))
    pdf.setFillColor(colors.white)
    pdf.setFont("Arabic", 19)
    pdf.drawRightString(width - 110, height - 43, arabic_text(name))
    pdf.setFont("Arabic", 10)
    pdf.drawRightString(width - 110, height - 65, name_en)
    pdf.setFillColor(colors.black)
    pdf.setFont("Arabic", 18)
    pdf.drawCentredString(width / 2, height - 140, arabic_text("التقرير اليومي للموقع"))


# جديد: رسم الصور، صورتين في كل صف
def draw_images(pdf, images, left, right, y):
    y = check_page(pdf, y, 260)
    draw_box(pdf, ["صور الموقع"], left, y, right - left, 28, 12, True, False)
    y -= 38
    w, h = (right - left - 10) / 2, 170
    for i, data_url in enumerate(images):
        if i % 2 == 0:
            if i:
                y -= h + 10
            y = check_page(pdf, y, h + 40)
        photo = Image.open(BytesIO(base64.b64decode(data_url.split(",", 1)[1])))
        photo = ImageOps.exif_transpose(photo).convert("RGB")  # يعدّل صور الجوال المقلوبة
        x = right - w if i % 2 == 0 else left
        pdf.drawImage(ImageReader(photo), x, y - h, w, h, preserveAspectRatio=True)
    return y - h - 10


# ---------- الصفحات ----------
def get_notes():
    return (request.get_json(silent=True) or {}).get("notes", "").strip()


@app.route("/")
def home():
    return app.send_static_file("index.html")


@app.route("/report", methods=["POST"])
def report():
    try:
        notes = get_notes()
        if not notes:
            return jsonify({"error": "الملاحظات فارغة"}), 400
        return jsonify(make_report(notes))
    except Exception as e:
        app.logger.exception("Report error")
        return jsonify({"error": str(e)}), 500


@app.route("/correct", methods=["POST"])
def correct_text():
    try:
        notes = get_notes()
        if not notes:
            return jsonify({"error": "اكتبي النص أولاً"}), 400
        prompt = f"""
صحح النص التالي إملائياً ونحوياً وحسّن علامات الترقيم.
حافظ على المعنى، ولا تضف أو تحذف أي معلومة، وأعد النص المصحح فقط دون شرح.

النص:
{notes}
"""
        return jsonify({"corrected": ask_model(prompt).text.strip()})
    except Exception as e:
        app.logger.exception("Correction error")
        return jsonify({"error": str(e)}), 500


@app.route("/download-pdf", methods=["POST"])
def download_pdf():
    try:
        data = request.get_json(silent=True) or {}
        points, fields = data.get("points", []), data.get("fields", {})
        images, report_date = data.get("images", []), data.get("date", "")
        if not isinstance(points, list):
            return jsonify({"error": "نص التقرير غير صحيح"}), 400
        if not isinstance(fields, dict):
            return jsonify({"error": "بيانات التقرير غير صحيحة"}), 400
        if report_date and not any("تاريخ" in str(k) for k in fields):
            fields["التاريخ"] = report_date

        buffer = BytesIO()
        pdf = canvas.Canvas(buffer, pagesize=A4)
        width, height = A4
        left, right = 40, width - 40
        full = right - left
        company = data.get("company") or {}
        name = company.get("name") or "شركة الآفاق للمقاولات"
        pdf.setTitle("التقرير اليومي - " + name)
        pdf.setAuthor(name)
        draw_header(pdf, width, height, name,
                    company.get("en") or "Al-Afaq Contracting Company", company.get("logo"), company.get("shape", "circle"))
        y = height - 165

        # اسم المشروع والخانات الإضافية
        row_names = ["التاريخ", "اليوم", "الساعة", "الموقع", "اسم المهندس"]
        for label, value in fields.items():
            if label in row_names or not str(value or "").strip():
                continue
            lines = split_lines(f"{label}: {value}", full - 16, 11)
            h = len(lines) * 16 + 12
            y = check_page(pdf, y, h + 40)
            draw_box(pdf, lines, left, y, full, h, center=False)
            y -= h + 10

        # جدول البيانات من اليمين لليسار
        row = [n for n in row_names if str(fields.get(n) or "").strip()]
        if row:
            col = full / len(row)
            values = [split_lines(fields[n], col - 8, 11) for n in row]
            h = max(len(v) for v in values) * 16 + 12
            y = check_page(pdf, y, h + 70)
            for i, name in enumerate(row):
                x = right - (i + 1) * col
                draw_box(pdf, [name], x, y, col, 26, shade=True)
                draw_box(pdf, values[i], x, y - 26, col, h)
            y -= h + 44

        # تفاصيل الأعمال ثم الصور
        y = check_page(pdf, y, 110)
        draw_box(pdf, ["تفاصيل الأعمال المنفذة"], left, y, full, 28, 12, True, False)
        y -= 50
        for paragraph in points:
            y = draw_text(pdf, paragraph, right - 4, y, full - 8)
        if images:
            y = draw_images(pdf, images, left, right, y)

        # التوقيع والختم
        y = check_page(pdf, y, 130)
        y = min(y - 30, 130)
        pdf.setFont("Arabic", 12)
        pdf.drawRightString(right, y, arabic_text("توقيع المهندس:"))
        pdf.drawString(left, y, arabic_text("ختم الشركة:"))

        pdf.save()
        buffer.seek(0)
        return send_file(buffer, mimetype="application/pdf", as_attachment=True,
                         download_name="تقرير_شركة_الآفاق.pdf")
    except Exception as e:
        app.logger.exception("PDF generation error")
        return jsonify({"error": "حدث خطأ أثناء إنشاء PDF: " + str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True)