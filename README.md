# SolarWinds Web Studio · ويب استديو SolarWinds

An Arabic and English studio for designing SolarWinds dashboards and widgets and writing SWQL, in the browser.

**[Open it online · افتحه الآن](https://yousefaqt.github.io/solarwinds-web-studio/)** · **[Download for offline use · حمّله محليًا](https://github.com/yousefaqt/solarwinds-web-studio/releases/latest)** · [العربية](#العربية) · [English](#english)

**Latest version · آخر نسخة:** [1.17.0](https://github.com/yousefaqt/solarwinds-web-studio/releases) · 31 December 2026

![A NOC dashboard in the studio with KPI tiles, a status donut and a CPU trend](docs/images/dashboard.webp)

> All values in the screenshots are invented sample data.<br>
> كل القيم في الصور بيانات تجريبية مختلقة.

## العربية

<div dir="rtl">

استديو يعمل في المتصفح لتصميم لوحات SolarWinds وعناصرها (Widgets) وكتابة استعلامات SWQL، بالعربية والإنجليزية. لا يحتاج إلى تثبيت، ويمكن تحميله ليعمل بلا إنترنت.

### المزايا

| الميزة | ما تقدمه لك |
|---|---|
| **اللوحات** | عدة لوحات مفتوحة معًا، سحب وتغيير حجم، تراجع وإعادة لكل لوحة، و75 قالبًا جاهزًا |
| **أنواع الـ Widget** | رقم KPI، ونسبي (حلقي ودائري وأعمدة وأشرطة)، وجدول، وخط زمني، ومؤشر المخاطر (Risk Score)، وخريطة (Map) |
| **الـ Widget المناسب** | يقترح النوع والإعدادات من أعمدة استعلامك، ويكتب خطوات تكراره في محرر SolarWinds |
| **محرر SWQL** | إكمال تلقائي، وكشف الأخطاء مع اقتراح التصحيح، وتنسيق الاستعلام، ونتيجة تعرض القيم الخام كما هي |
| **تحويل الوحدات** | من Kbps إلى Tbps ومن KB إلى TB بنقرة، مع `Round` |
| **الخصائص المخصصة** | أضف خصائص خادمك واحدة أو دفعة واحدة، لتظهر في القائمة والإكمال والمعاينة |
| **البناء المرئي** | اختر الكيانات والأعمدة بالنقر، ويُكتب الربط والاستعلام تلقائيًا |
| **المكتبة** | أكثر من 1,100 استعلام جاهز، مع عناصر تُكتب آليًا لكل كيان وخاصية |
| **الكتالوج** | 2,067 كيانًا و36,172 عمودًا من مخطط SWIS 2026.2 |
| **الشرح** | بطاقة عند مرور المؤشر تشرح الكيان والعمود والدالة والخيار مع مثال |
| **الاستيراد والتصدير** | مشروع كامل، ولوحة JSON، واستعلامات SWQL، ونتائج CSV |
| **المظهر واللغة** | فاتح أو داكن أو تلقائي بحسب جهازك، وتبديل بين العربية والإنجليزية بنقرة |

### الجديد منذ 1.12.0

- **1.17.0:** قسم «المجموعات والاعتماديات» في المكتبة، و38 استعلامًا جديدًا للمجموعات والاعتماديات وعُقد NCM.
- **1.16.0:** ربط المجموعات `Orion.Container` بالعُقد ووسطاء الربط والأقراص والتطبيقات، وربط الاعتماديات، وروابط لكيانات أكثر. الروابط المستنتجة من الأسماء عليها عبارة «تأكد منه».
- **1.15.1:** شريط علوي أوضح، وصفحة «الربط بـ SolarWinds» لخطوات الربط فقط، أما الملفات فمن «استيراد» و«تصدير».
- **1.15.0:** مؤشر المخاطر والخريطة، وقبول الاسم المستعار في `GROUP BY`، وقبول أسماء الألوان مثل `green`.
- **1.14.0:** الـ Widget المناسب للاستعلام مع خطوات نقله إلى SolarWinds، ونتيجة الاستعلام بقيمها الخام.
- **1.13.0:** تحويل الوحدات بـ `Round`، والخصائص المخصصة.

### الإكمال التلقائي

يفهم موضع المؤشر، حتى داخل علامتي التنصيص. اكتب بداية الاسم، ثم اختر: يبدأ بـ، أو يحتوي على، أو ينتهي بـ.

![الإكمال التلقائي داخل شرط LIKE](docs/images/completion.webp)

### شرح كل خيار

مرّر المؤشر على أي عمود أو خيار لترى معناه وفيمَ يُستخدم.

![بطاقة تشرح عمود LastSync واستخدامه](docs/images/explanations.webp)

### من الاستعلام إلى الـ Widget

تظهر نتيجة الاستعلام خامًا، وتحتها الـ Widget المناسب جاهزًا بإعداداته. قسم «نقله إلى SolarWinds» يسرد الإعدادات بترتيب محرر SolarWinds لتكررها هناك.

![نتيجة خام وتحتها جدول مقترح بأيقونات وحدود](docs/images/suggested-widget.webp)

![خطوات تكرار الإعدادات في محرر SolarWinds](docs/images/transfer-steps.webp)

### تحويل القيم الكبيرة

![أزرار تحويل السرعات من Kbps إلى Tbps](docs/images/convert.webp)

### الخصائص المخصصة

لا يتغير شيء في خادمك. تُحفظ الأسماء في متصفحك وفي ملف المشروع.

![نافذة تعريف الخصائص المخصصة](docs/images/custom-properties.webp)

### مؤشر المخاطر والخريطة

الخريطة في الاستديو رسم توضيحي، لأن SolarWinds تعرض خريطة جاهزة من Intelligent Maps في خادمك.

![مؤشر المخاطر وخريطة على لوحة](docs/images/risk-and-map.webp)

### البناء المرئي

![ربط العُقد بالأقراص في البناء المرئي](docs/images/visual-builder.webp)

### المكتبة

![مكتبة الاستعلامات الجاهزة](docs/images/library.webp)

### خصائص الـ Widget

![لوحة خصائص الـ Widget بجانب اللوحة](docs/images/properties.webp)

### الربط بـ SolarWinds

خطوات تصدير لوحتك إلى خادمك، والمعاينة ببيانات خادمك عبر سكربت تشغّله أنت.

![صفحة الربط بـ SolarWinds](docs/images/connect.webp)

### طريقة الاستخدام

1. افتح النسخة على الإنترنت من الرابط في الأعلى.
2. للعمل بلا إنترنت، حمّل `SolarWinds-Web-Studio.zip` من صفحة الإصدارات، وفك ضغطه كاملًا، ثم افتح `index.html` في Chrome أو Edge حديث.
3. لنقل لوحاتك بين جهازين أو نسختين، اختر «تصدير» ثم «المشروع كاملًا»، واستورد الملف في الجهة الأخرى.

### قبل أن تبدأ

- الاستديو لا يتصل بخادم SolarWinds. المعاينة على بيانات تجريبية، إلا إذا حمّلت نتائج السكربت الذي يكتبه لك ليعمل على جهازك.
- تصدير لوحة JSON يحتاج إلى ملف لوحة مصدّر من خادمك فيه مثال من كل نوع تريده، ولا يدخل فيه الخط الزمني. خطواته في صفحة «الربط بـ SolarWinds».
- ألوان الحدود في المعاينة للتوضيح. في SolarWinds تتبع الحدود المضبوطة في خادمك.
- جرّب الاستعلامات واللوحات على خادم اختبار قبل استخدامها في بيئة العمل.
- لوحاتك محفوظة في متصفحك فقط، فاحتفظ بنسخة من ملف المشروع.

**إعداد وتطوير:** المهندس يوسف بن عبدالله القهيدان

</div>

## English

A browser studio for designing SolarWinds dashboards and widgets and writing SWQL queries, in Arabic and English. Nothing to install, and it can be downloaded to run offline.

![The studio in English with the dark theme](docs/images/dark-english.webp)

### Features

| Feature | What you get |
|---|---|
| **Dashboards** | Several dashboards open at once, drag and resize, undo and redo for each, and 75 ready templates |
| **Widget types** | KPI, proportional (donut, pie, columns and bars), table, time series, Risk Score and Map |
| **Suggested widget** | Picks the type and settings from the columns of your query, and lists the steps to repeat it in the SolarWinds editor |
| **SWQL editor** | Completion, error checking with suggested corrections, query formatting, and a result that shows the raw values |
| **Unit conversion** | From Kbps to Tbps and from KB to TB in one click, with `Round` |
| **Custom properties** | Add your server’s properties one by one or all at once, and they appear in the list, completion and preview |
| **Visual builder** | Pick entities and columns by clicking; the join and the query are written for you |
| **Library** | More than 1,100 ready queries, plus items generated for every entity and property |
| **Catalog** | 2,067 entities and 36,172 columns from the SWIS 2026.2 schema |
| **Explanations** | Hover cards that explain entities, columns, functions and choices, with examples |
| **Import and export** | Whole project, dashboard JSON, SWQL queries and CSV results |
| **Appearance and language** | Light, dark or automatic to match your device, and one click between Arabic and English |

### New since 1.12.0

- **1.17.0:** A “Groups and dependencies” section in the library, with 38 new queries for groups, dependencies and NCM nodes.
- **1.16.0:** Groups (`Orion.Container`) now join to nodes, interfaces, volumes and applications; dependencies join too, and many more entities can be linked. Joins inferred from names are marked “check it”.
- **1.15.1:** A clearer top bar. The “Connect to SolarWinds” page now holds only the connection steps; files are under “Import” and “Export”.
- **1.15.0:** Risk Score and Map, column aliases accepted in `GROUP BY`, and colour names such as `green` accepted.
- **1.14.0:** A suggested widget for each query with the steps to move it to SolarWinds, and query results shown as raw values.
- **1.13.0:** Unit conversion with `Round`, and custom properties.

### Completion

It reads the position of the caret, even inside quotes. Type the start of a name, then choose: starts with, contains or ends with.

![Completion inside a LIKE condition](docs/images/completion-en.webp)

### Every choice explained

Hover over a column or a choice to see what it means and what it is used for.

![A card that explains the LastSync column and its use](docs/images/explanations-en.webp)

### From query to widget

The query result shows raw values, with a suggested widget ready below it. “Move it to SolarWinds” lists the settings in the order of the SolarWinds editor, so you can repeat them there.

![A raw result with a suggested table below it, with icons and thresholds](docs/images/suggested-widget-en.webp)

![Steps to repeat the settings in the SolarWinds editor](docs/images/transfer-steps-en.webp)

### Convert large values

![Buttons that convert rates from Kbps to Tbps](docs/images/convert-en.webp)

### Custom properties

Nothing changes on your server. The names are saved in your browser and in the project file.

![The custom properties window](docs/images/custom-properties-en.webp)

### Risk Score and Map

The map in the studio is a sketch, because SolarWinds shows a ready map from Intelligent Maps on your server.

![Risk Score and Map on a dashboard](docs/images/risk-and-map-en.webp)

### Visual builder

![Joining nodes and volumes in the visual builder](docs/images/visual-builder-en.webp)

### Library

![The library of ready queries](docs/images/library-en.webp)

### Widget properties

![The widget properties panel beside the dashboard](docs/images/properties-en.webp)

### Connect to SolarWinds

The steps to export your dashboard to your server, and to preview with your server’s data through a script you run yourself.

![The Connect to SolarWinds page](docs/images/connect-en.webp)

### How to use it

1. Open the online copy from the link at the top.
2. To work offline, download `SolarWinds-Web-Studio.zip` from the releases page, unzip the whole folder, then open `index.html` in a recent Chrome or Edge.
3. To move your dashboards between computers or copies, export the whole project and import the file on the other side.

### Before you start

- The studio does not connect to a SolarWinds server. The preview uses sample data unless you load results from the script it writes for you to run yourself.
- Dashboard JSON export needs a dashboard file exported from your own server with an example of each type you want, and time series widgets are not included in it. The steps are on the “Connect to SolarWinds” page.
- Threshold colours in the preview are an illustration. In SolarWinds they follow the thresholds set on your server.
- Try queries and dashboards on a test server before using them in production.
- Your dashboards are saved only in your browser, so keep a copy of the project file.

**Designed and developed by** Eng. Yousef bin Abdullah Al-Quheedan

## License · الترخيص

Code: [MIT](LICENSE). Bundled fonts: SIL Open Font License, see the [`fonts`](fonts) folder.

An independent tool, not affiliated with SolarWinds. SolarWinds is a trademark of its owner.

<p dir="rtl">أداة مستقلة غير تابعة لشركة SolarWinds.</p>
