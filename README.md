# SolarWinds Web Studio · ويب استديو SolarWinds

Unofficial Arabic and English studio for designing SolarWinds dashboards and widgets and writing SWQL, in the browser.

**[Open it online · افتحه الآن](https://yousefaqt.github.io/solarwinds-web-studio/)** · **[Download for offline use · حمّله محليًا](https://github.com/yousefaqt/solarwinds-web-studio/releases/latest)** · [العربية](#العربية) · [English](#english)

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
| **أنواع الـ Widget** | رقم KPI، ونسبي (حلقي ودائري وأعمدة وأشرطة)، وجدول، وخط زمني |
| **محرر SWQL** | إكمال تلقائي، وكشف الأخطاء مع اقتراح التصحيح، وتنسيق الاستعلام |
| **البناء المرئي** | اختر الكيانات والأعمدة بالنقر، ويُكتب الربط والاستعلام تلقائيًا |
| **المكتبة** | أكثر من 1,000 استعلام جاهز، مع عناصر تُكتب آليًا لكل كيان وخاصية |
| **الكتالوج** | 2,067 كيانًا و36,172 عمودًا من مخطط SWIS 2026.2 |
| **الشرح** | بطاقة عند مرور المؤشر تشرح الكيان والعمود والدالة والخيار مع مثال |
| **الاستيراد والتصدير** | مشروع كامل، ولوحة JSON، واستعلامات SWQL، ونتائج CSV |

### الإكمال التلقائي

يفهم موضع المؤشر، حتى داخل علامتي التنصيص. اكتب بداية الاسم، ثم اختر: يبدأ بـ، أو يحتوي على، أو ينتهي بـ.

![الإكمال التلقائي داخل شرط LIKE](docs/images/completion.webp)

### شرح كل خيار

مرّر المؤشر على أي عمود أو خيار لترى معناه وفيمَ يُستخدم.

![بطاقة تشرح عمود LastSync واستخدامه](docs/images/explanations.webp)

### البناء المرئي

![ربط العُقد بالأقراص في البناء المرئي](docs/images/visual-builder.webp)

### المكتبة

![مكتبة الاستعلامات الجاهزة](docs/images/library.webp)

### خصائص الـ Widget

![لوحة خصائص الـ Widget بجانب اللوحة](docs/images/properties.webp)

### طريقة الاستخدام

1. افتح النسخة على الإنترنت من الرابط في الأعلى.
2. للعمل بلا إنترنت، حمّل `SolarWinds-Web-Studio.zip` من صفحة الإصدارات، وفك ضغطه كاملًا، ثم افتح `index.html` في Chrome أو Edge حديث.
3. لنقل لوحاتك بين جهازين أو نسختين، اختر «تصدير» ثم «المشروع كاملًا»، واستورد الملف في الجهة الأخرى.

### قبل أن تبدأ

- الاستديو لا يتصل بخادم SolarWinds. المعاينة على بيانات تجريبية، إلا إذا حمّلت نتائج السكربت الذي يكتبه لك ليعمل على جهازك.
- تصدير لوحة JSON يحتاج إلى ملف لوحة مصدّر من خادمك، ولا يدخل فيه الخط الزمني.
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
| **Widget types** | KPI, proportional (donut, pie, columns and bars), table and time series |
| **SWQL editor** | Completion, error checking with suggested corrections, and query formatting |
| **Visual builder** | Pick entities and columns by clicking; the join and the query are written for you |
| **Library** | More than 1,000 ready queries, plus items generated for every entity and property |
| **Catalog** | 2,067 entities and 36,172 columns from the SWIS 2026.2 schema |
| **Explanations** | Hover cards that explain entities, columns, functions and choices, with examples |
| **Import and export** | Whole project, dashboard JSON, SWQL queries and CSV results |

### Completion

It reads the position of the caret, even inside quotes. Type the start of a name, then choose: starts with, contains or ends with.

![Completion inside a LIKE condition](docs/images/completion-en.webp)

### Every choice explained

Hover over a column or a choice to see what it means and what it is used for.

![A card that explains the LastSync column and its use](docs/images/explanations-en.webp)

### Visual builder

![Joining nodes and volumes in the visual builder](docs/images/visual-builder-en.webp)

### Library

![The library of ready queries](docs/images/library-en.webp)

### Widget properties

![The widget properties panel beside the dashboard](docs/images/properties-en.webp)

### How to use it

1. Open the online copy from the link at the top.
2. To work offline, download `SolarWinds-Web-Studio.zip` from the releases page, unzip the whole folder, then open `index.html` in a recent Chrome or Edge.
3. To move your dashboards between computers or copies, export the whole project and import the file on the other side.

### Before you start

- The studio does not connect to a SolarWinds server. The preview uses sample data unless you load results from the script it writes for you to run yourself.
- Dashboard JSON export needs a dashboard file exported from your own server, and time series widgets are not included in it.
- Try queries and dashboards on a test server before using them in production.
- Your dashboards are saved only in your browser, so keep a copy of the project file.

**Designed and developed by** Eng. Yousef bin Abdullah Al-Quheedan

## License · الترخيص

Code: [MIT](LICENSE). Bundled fonts: SIL Open Font License, see the [`fonts`](fonts) folder.

An independent tool, not affiliated with SolarWinds. SolarWinds is a trademark of its owner.

<p dir="rtl">أداة مستقلة غير تابعة لشركة SolarWinds.</p>
