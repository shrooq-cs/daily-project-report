// ---------- العناصر ----------
const $ = id => document.getElementById(id);
const notes = $("notes"), result = $("result"), dateInput = $("date"), reportFields = $("reportFields");
const days = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const FIELDS = "#reportFields .field, .extra-fields-container .field";
const company = JSON.parse(localStorage.getItem("company")) ||
  { name: "شركة الآفاق للمقاولات", en: "Al-Afaq Contracting Company", logo: "" };

// ينشئ عنصر جديد (زر، عنوان...)
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// ---------- التاريخ واليوم والوقت ----------
const daySelect = make("select", { id: "day" });
days.forEach(d => daySelect.add(new Option(d, d)));
$("day").replaceWith(daySelect);

function updateDay() {
  if (dateInput.value) daySelect.value = days[new Date(dateInput.value + "T12:00:00").getDay()];
}

const now = new Date();
dateInput.value = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  .map(n => String(n).padStart(2, "0")).join("-");
$("time").value = now.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" });
updateDay();
dateInput.onchange = updateDay;

// ---------- الخانات ----------
const allFields = () => [...document.querySelectorAll(FIELDS)];
const nameOf = field => field.querySelector("label").textContent.trim();
const findField = name => allFields().find(f => nameOf(f) === name);
const getReportFields = () =>
  Object.fromEntries(allFields().map(f => [nameOf(f), f.querySelector("input, select").value]));

// تغيير اسم الخانة بالضغط عليه
function editableLabel(label) {
  label.style.cursor = "pointer";
  label.title = "اضغطي لتغيير اسم الخانة";
  label.onclick = () => {
    const oldName = label.textContent.trim();
    const name = prompt("اكتبي الاسم الجديد للخانة:", oldName)?.trim();
    if (name === undefined) return;
    if (!name) return alert("اسم الخانة لا يمكن أن يكون فارغاً");
    if (name !== oldName && findField(name)) return alert("هذا الاسم مستخدم بالفعل");
    const input = label.parentElement.querySelector("input, select");
    label.textContent = name;
    if (input.tagName === "INPUT") input.placeholder = name;
  };
}
allFields().forEach(f => editableLabel(f.querySelector("label")));

// حذف خانة
$("deleteField").onclick = () => {
  const name = $("deleteFieldName").value.trim();
  if (!name) return alert("اكتبي اسم الخانة أولاً");
  const field = findField(name);
  if (!field) return alert("لم أجد خانة بهذا الاسم");
  field.remove();
  $("deleteFieldName").value = "";
  alert("تم حذف الخانة");
};

// إضافة خانة
$("addField").onclick = () => {
  const name = $("newFieldName").value.trim();
  if (!name) return alert("اكتبي اسم الخانة الجديدة");
  if (findField(name)) return alert("هذه الخانة موجودة بالفعل");

  const place = prompt("اكتبي مكان إضافة الخانة:\n\nأمثلة:\nبعد التاريخ\nقبل اسم المهندس\nتحت ملاحظة المهندس\nفوق ملاحظة المهندس\nفي النهاية")?.trim();
  if (place === undefined) return;
  if (!place) return alert("اكتبي مكان إضافة الخانة");

  const field = make("div", { className: "field" });
  const label = make("label", { textContent: name });
  editableLabel(label);
  field.append(label, make("input", { type: "text", placeholder: name }));

  if (place === "في النهاية") {
    reportFields.append(field);
  } else {
    const match = place.match(/^(بعد|قبل|تحت|فوق)\s+(.+)$/);
    if (!match) return alert("اكتبي المكان بهذا الشكل: تحت ملاحظة المهندس");
    const after = match[1] === "بعد" || match[1] === "تحت";
    const target = match[2].trim();

    if (target.includes("ملاحظ") && target.includes("مهندس")) {
      const section = document.querySelector(".notes-section");
      let box = document.querySelector(".extra-fields-container");
      if (!box) {
        box = make("section", { className: "info extra-fields-container" });
        section.after(box);
      }
      if (!after) section.before(box);
      box.append(field);
    } else {
      const other = findField(target);
      if (!other) return alert("لم أجد خانة باسم: " + target);
      after ? other.after(field) : other.before(field);
    }
  }
  $("newFieldName").value = "";
  alert("تمت إضافة الخانة في المكان المحدد");
};

// ---------- الاتصال بالسيرفر ----------
async function post(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "تعذر تنفيذ الطلب");
  }
  return response;
}

// يعطل الزر أثناء الانتظار ويعرض الأخطاء
async function busy(button, waitText, task) {
  const oldText = button.textContent;
  button.disabled = true;
  button.textContent = waitText;
  try {
    await task();
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
    button.textContent = oldText;
  }
}

$("correct").onclick = () => {
  const text = notes.value.trim();
  if (!text) return alert("اكتبي الملاحظات أولاً");
  busy($("correct"), "جاري التصحيح...", async () => {
    notes.value = (await (await post("/correct", { notes: text })).json()).corrected;
    alert("تم تصحيح النص بنجاح");
  });
};

$("go").onclick = () => {
  const text = notes.value.trim();
  if (!text) return alert("اكتبي الملاحظات أولاً");
  busy($("go"), "جاري إنشاء التقرير...", async () => {
    showReport(await (await post("/report", { notes: text })).json());
  });
};

// ---------- جديد: الصور (تصغيرها قبل الإرسال) ----------
async function getImages() {
  const files = [...($("images")?.files || [])]; // فارغة إذا انحذفت الخانة
  return Promise.all(files.map(async file => {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    const canvas = make("canvas", { width: img.width * scale, height: img.height * scale });
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  }));
}

// ---------- عرض التقرير ----------
function addReportItem(text = "") {
  const item = make("div", { className: "report-item" });
  const remove = make("button", { textContent: "حذف الملاحظة", className: "delete-btn" });
  remove.onclick = () => item.remove();
  item.append(make("textarea", { value: text }), remove);
  result.append(item);
}

function showReport(data) {
  result.replaceChildren(make("h2", { textContent: "التقرير اليومي - " + company.name }));

  // جديد: تنبيهات الفحص (ما تنطبع في PDF)
  if (data.warnings?.length) {
    result.append(make("div", {
      className: "report-item",
      style: "border-color:#a63d3d; color:#a63d3d; white-space:pre-line",
      textContent: "⚠️ راجعي هذه الجمل، ما لقينا لها أصل واضح في الملاحظات:\n" + data.warnings.join("\n")
    }));
  }

  data.points.forEach(addReportItem);

  const add = make("button", { textContent: "+ إضافة ملاحظة", className: "secondary" });
  add.onclick = () => addReportItem();
  const download = make("button", { textContent: "تحميل التقرير PDF" });
  download.onclick = () => busy(download, "جاري تجهيز PDF...", downloadPdf);
  result.append(add, download);
}

async function downloadPdf() {
  const points = [...result.querySelectorAll(".report-item textarea")]
    .map(t => t.value.trim()).filter(Boolean);
  const response = await post("/download-pdf", {
    points, date: dateInput.value, fields: getReportFields(), images: await getImages(), company
  });
  const url = URL.createObjectURL(await response.blob());
  make("a", { href: url, download: `تقرير_${company.name}.pdf` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- بيانات الشركة (تنحفظ في المتصفح) ----------
function applyCompany() {
  document.title = company.name;
  document.querySelector(".company-header h1").textContent = company.name;
  document.querySelector(".company-header p").textContent = company.en;
  document.querySelector("footer p").textContent = company.name;
  if (company.logo) {
    document.querySelector(".company-logo").replaceChildren(
      make("img", { src: company.logo, style: "width:75%;height:75%;object-fit:contain" }));
  }
  const title = result.querySelector("h2");
  if (title) title.textContent = "التقرير اليومي - " + company.name;
}
applyCompany();

$("saveCompany").onclick = () => busy($("saveCompany"), "جاري الحفظ...", async () => {
  company.name = $("companyName").value.trim() || company.name;
  company.en = $("companyEn").value.trim() || company.en;
  const file = $("companyLogo").files[0];
  if (file) {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 300 / Math.max(img.width, img.height));
    const canvas = make("canvas", { width: img.width * scale, height: img.height * scale });
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    company.logo = canvas.toDataURL("image/png");
  }
  localStorage.setItem("company", JSON.stringify(company));
  applyCompany();
  alert("تم الحفظ");
});

// ---------- مثال واختصار ----------
$("sample").onclick = () => {
  notes.value = "اليوم صبينا سقف الدور الثاني والخرسانة تأخرت ساعتين وتم فحص الموقع بعد الانتهاء";
};
notes.onkeydown = e => {
  if (e.key === "Enter" && e.ctrlKey) $("go").click();
};