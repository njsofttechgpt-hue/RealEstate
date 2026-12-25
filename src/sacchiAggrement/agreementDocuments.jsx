import React from "react";

const value = (row, key, fallback = "") => {
  const result = row?.[key.toUpperCase()] ?? row?.[key];
  return result == null ? fallback : String(result);
};
const upper = (row, key) => value(row, key).toUpperCase();
const numeric = (row, key) => {
  const amount = Number(value(row, key, "0").replace(/,/g, ""));
  return Number.isFinite(amount) ? Math.trunc(amount) : 0;
};
const money = (row, key) => String(numeric(row, key));
const amountWords = (amount) => {
  const units = [
    "Zero",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];
  const convert = (number) => {
    if (number < 20) return units[number];
    if (number < 100)
      return (
        tens[Math.floor(number / 10)] +
        (number % 10 ? ` ${convert(number % 10)}` : "")
      );
    if (number < 1000)
      return `${units[Math.floor(number / 100)]} Hundred${number % 100 ? ` And ${convert(number % 100)}` : ""}`;
    if (number < 100000)
      return `${convert(Math.floor(number / 1000))} Thousand${number % 1000 ? ` ${convert(number % 1000)}` : ""}`;
    if (number < 10000000)
      return `${convert(Math.floor(number / 100000))} Lakh${number % 100000 ? ` ${convert(number % 100000)}` : ""}`;
    if (number < 1000000000)
      return `${convert(Math.floor(number / 10000000))} Crore${number % 10000000 ? ` ${convert(number % 10000000)}` : ""}`;
    return `${convert(Math.floor(number / 1000000000))} Arab${number % 1000000000 ? ` ${convert(number % 1000000000)}` : ""}`;
  };
  return convert(Math.max(0, Math.trunc(amount)));
};
const roundToEven = (number) => {
  const floor = Math.floor(number);
  const fraction = number - floor;
  if (fraction < 0.5) return floor;
  if (fraction > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
};
const dateShowFor = (row, months) => {
  const match = value(row, "AGREEMENT_DATE").match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
  );
  if (!match) return "01-01-2027";
  const day = Number(match[1]);
  const date = new Date(
    Date.UTC(Number(match[3]), Number(match[2]) - 1 + months, 1),
  );
  const lastDay = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
};
const dateOrdinal = (row) => {
  const raw = value(row, "TODAY_DATE");
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return raw.toUpperCase();
  const day = Number(match[1]);
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : { 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th";
  const month = new Date(
    Number(match[3]),
    Number(match[2]) - 1,
    1,
  ).toLocaleString("en-US", { month: "long" });
  return `${day}${suffix} DAY OF ${month} ${match[3]}`.toUpperCase();
};
const companyHindi = (cp) =>
  cp === "1"
    ? "जय सच्चिदानंद रियालिटीज"
    : cp === "4"
      ? "सच्चिदानंद स्पेस रियालिटीज"
      : "सच्चिदानंद रियालिटीज";
const className = "agreep";

// export function AgreementDocumentStyles() {
//   return <style>{`*{box-sizing:border-box}html,body{margin:0;padding:8px;width:100%;max-width:100%;overflow-x:hidden;background:#fff;color:#000;font-family:"Times New Roman",serif;font-size:16px}.agreement-document{width:100%;max-width:820px;margin:0 auto;overflow-x:hidden;font:inherit;color:inherit;word-wrap:break-word;overflow-wrap:break-word}.agreement-document table{width:100%;border-collapse:collapse;table-layout:fixed}.agreement-document td{vertical-align:top;word-wrap:break-word;overflow-wrap:break-word}.agreep{text-align:justify;margin-left:4%;margin-right:4%;font-size:17px;line-height:1.6;word-wrap:break-word;overflow-wrap:break-word}.text-center{text-align:center}@media(max-width:600px){.agreep{margin-left:2%;margin-right:2%;font-size:15px}.agreement-document h1{font-size:22px!important}.agreement-document h2{font-size:18px!important}}@media print{html,body{margin:8px;padding:0;
//     overflow:}
//     .agreement-document{max-width:100%;overflow:hidden}}`}</style>;
// }
export function AgreementDocumentStyles() {
  return (
   
<style>{`*{box-sizing:border-box}
html,body{margin:0;padding:8px;width:100%;max-width:100%;overflow-x:hidden;background:#fff;color:#000;font-family:"Times New Roman",serif;font-size:16px}
.agreement-document{width:100%;max-width:740px;margin:0 auto;overflow-x:hidden;font:inherit;color:inherit;word-wrap:break-word;overflow-wrap:break-word;line-height:1.45}
.agreement-document table{width:100%;border-collapse:collapse;table-layout:fixed}
.agreement-document td{vertical-align:top;word-wrap:break-word;overflow-wrap:break-word}
.agreep{
  text-align:justify;
  margin-left:4%;
  margin-right:4%;
  font-size:17px;
  line-height:1.45;
  word-spacing:1px;
  word-wrap:break-word;
  overflow-wrap:break-word;
}
.text-center{text-align:center}

@media(max-width:600px){
  .agreep{margin-left:2%;margin-right:2%;font-size:15px;line-height:1.4}
  .agreement-document h1{font-size:22px!important}
  .agreement-document h2{font-size:18px!important}
}

@media print{
  @page{size:A4;margin:10mm 15mm 10mm 20mm}
  html,body{margin:0;padding:0;overflow:visible}
  .agreement-document{max-width:100%;overflow:visible;line-height:1.42}
  .agreement-document table{page-break-inside:avoid;break-inside:avoid}
  .agreep{font-size:16.5px!important;line-height:1.4!important;margin-left:3%!important;margin-right:3%!important;margin-top:6px!important;margin-bottom:6px!important}
  .agreement-document h1{font-size:26px!important;margin:6px 0!important}
  .agreement-document h2{font-size:20px!important;margin:3px 0!important}
  .agreement-document h3{font-size:17px!important;margin:10px 0!important}
  .deed-doc .deed-sig{page-break-inside:avoid;break-inside:avoid;margin-top:20px!important}
  .deed-doc .deed-sig p{font-size:15.5px!important;line-height:1.38!important}
}

.deed-doc .deed-whereas{
  break-before:page!important;
  page-break-before:always!important;
}`}</style>

  );
}

function StandardAgreement({ data }) {
  const cp = value(data, "CPCODE");
  const company =
    cp === "4" ? "सच्चिदानंद स्पेस रियालिटीज" : "जय सच्चिदानंद रियालिटीज";
  const developer =
    cp === "1" || cp === "4" ? "पंकज रामरावजी ठाकरे" : "प्रविण वामनराव भोयर";
  return (
    <div id="GFG" className="agreement-document" lang="hi">
      <Breaks count={20} />
      <div className="text-center">
        <h2 style={{ fontSize: 22, textAlign: "center" }}>
          प्रस्तावित {value(data, "PROJECT_NAME")} मे निवेश के तहत
        </h2>
        <h1 style={{ fontSize: 28, textAlign: "center" }}>
          आवंटन का करार/बयनामा
        </h1>
      </div>
      <br />
      <br />
      <table style={{ width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ width: "10%" }} />
            <td style={{ width: "80%" }}>
              <p style={{ fontSize: 16, marginLeft: 125 }}>
                <span style={{ marginLeft: -125 }}>लिखके लेनेवाला - </span>
                <span>
                  {upper(data, "NAME_DTL")}
                  <br />
                  वय - {value(data, "AGE")} वर्षे व्यवसाय -{" "}
                  {value(data, "OCCUPATION")}
                  <br />
                  Adhar No. -{value(data, "AADHAR_NO")}
                  <br />
                  Mobile No. - {value(data, "MOBILE_NO")}
                  <br />
                  पत्ता - {upper(data, "ADDR")}
                  <br />
                </span>
              </p>
              <br />
              <p style={{ fontSize: 16, marginLeft: 125 }}>
                <span style={{ marginLeft: -125 }}>लिखके देनेवाला - </span>
                <span>
                  {company}, नागपूर
                  <br />
                  तर्फे : श्री. {developer},<br />
                  वय - {cp === "1" || cp === "4" ? "32" : "43"} वर्षे व्यवसाय -
                  BUSINESS
                  <br />
                  Aadhar No. [Aadhaar Redacted]
                  <br />
                  पत्ता - F/4, Sanchyani Complex, Trimurti Nagar, Nagpur
                  <br />
                </span>
              </p>
            </td>
            <td style={{ width: "10%" }} />
          </tr>
        </tbody>
      </table>
      <Breaks count={6} />
      <p className="agreep">
        &nbsp;&nbsp;&nbsp;सन {value(data, "AGREEMENT_YEAR")} साल मे यह बयनामा
        आपसी सहमतीसे निष्पादित करते है की लिखके देनेवाले / विकासक के हक्क और
        अधिकार मे धारीत मौजा - {value(data, "MAUJA")} प.ह.न. -{" "}
        {value(data, "PHN")} तालुका -{value(data, "TALUKA")} जिला -{" "}
        {value(data, "DISTRICT")} मे स्थित भूमापन / खसरा गट नं. -{" "}
        {value(data, "KHASARA")} मे प्रस्तावित {value(data, "PROJECT_NAME")}{" "}
        अभिन्यास की परीयोजना कार्यान्वित हूई है| तथा इस परीयोजना मे लिख
        लेनेवाले/निवेशक यह लाभान्वीत होने हेतु लघु-निवेशक के रूप मे संमिलित होने
        के लिए अपना प्रस्ताव लिखके देनेवाले / विकासक से प्रार्थना की है| लिखके
        लेनेवाले / निवेशक ने उक्त परियोजना के सभी जोखीम एवं उक्त निवेशके दायित्व
        का अवलोकन कर ही अपने मर्जीनुसार जैसे है उस स्थिति मे यह सौदा निवेशक के
        माध्यम से कर रहे है| सो लिखके देनेवाले / विकासक द्वारा प्रस्तावित{" "}
        {value(data, "PROJECT_NAME")} अभिन्यासमे का प्रस्तावित भूखंड / प्लॉट नं.
        {value(data, "PLOT_NO")} जिसका अनुमानित कुल क्षेत्रफल{" "}
        {value(data, "AREA_SQ_FT")} चौ. फुट का प्रस्ताव दिया है| यह प्रस्तावित
        भूखंड / प्लॉट {value(data, "RATE")}/- प्रति चौ. फुट के हिसाब से कुल
        रक्कम रुपये {money(data, "TOTAL_COST")}/- (
        {amountWords(numeric(data, "TOTAL_COST"))} Only) मे उभयपक्ष मे आवंटन का
        सौदा हूआ है| उस समक्ष, आज तारीख {value(data, "AGREEMENT_DATE")} बयान के
        लिए हुई निवेश रक्कम रु.{money(data, "DOWN_PAYMENT")}/- (
        {amountWords(numeric(data, "DOWN_PAYMENT"))} Only)नगद / चेक रक्कम
        प्राप्त हुई | प्रस्तावित निवेश के रूप मे भूखंड / प्लॉट की बची हुई रक्कम
        रू.{money(data, "BALANCE_AMOUNT")}/- (
        {amountWords(numeric(data, "BALANCE_AMOUNT"))} Only) आजसे रुपये{" "}
        {money(data, "EMI_AMOUNT")}/- (
        {amountWords(numeric(data, "EMI_AMOUNT"))} Only){" "}
        {value(data, "TENNURE")} मासिक किस्तो मे बिना चुके निहित तिथीको{" "}
        {companyHindi(cp)}, नागपूर के नामसे ही मासिक निवेशका धनादेष प्रदान कर
        पंजीकृत दस्ताऐवज / रजीस्ट्रि के पहले देने का तय हूआ है| पंजीकृत दस्ताऐवज
        / रजीस्ट्रि का संपूर्ण खर्चा, लिखके लेनेवाले / निवेशक के तरफ रहेगा व
        उनको ही करनेका मंजूर है| प्रस्तावित अभिन्यास की मंजूरी तथा सभी विकसन
        कार्य प्रचलित विकास नियमावली के तहत शासकीय नियम अनुसार रहेगा| दिये हुए
        मूल्य / रेट मे लेआऊट / प्रस्तावित अभिन्यास मंजूरी और लेआऊट डेवलपमेंट /
        विकसन का खर्चा लिखकर देनेवाले/ विकासक के तरफ रहेगा|
        <br />
        <br />
        प्रस्थावित भूखंड / प्लॉट की चर्तु:सिमा :<br />
        पूरब : {value(data, "EAST")}
        <br />
        पश्चिम : {value(data, "WEST")}
        <br />
        उत्तर : {value(data, "NORTH")}
        <br />
        दक्षिण : {value(data, "SOUTH")}
        <br />
        <br />
        स्थानीय विकास प्राधिकरन / नगर रचना कार्यालय के अनुसार प्रस्तावित
        अभिन्यास / लेआऊट मंजुर करते समय प्रस्तावित भूखंड / प्लॉट का आकारमान /
        साईज एवं क्षेत्रफल कम जादा होने पर ज्यादाकी रक्कम लिखके लेनेवाले /
        निवेशक को देनी पडेगी यह मंजूर है| स्थानिक विकास प्राधिकरण{" "}
        {value(data, "PROJECT_CODE") !== "6" && (
          <>
            / नगर रचना कार्यालय के नुसार प्रस्तावित भूखंड/प्लॉट नंबर मे जोभी
            परिवर्तन बदल होनेपर बदला हुआ प्लॉट नंबर मंजूर एवं कबूल करनेका लिखके
            लेनेवाले / निवेशक को मान्य व कबूल है
          </>
        )}
        | यह लिखके लेनेवाले निवेशक को बंधनकारक रहेगा| अगर प्रस्तावित{" "}
        {value(data, "PROJECT_NAME")} अभिन्यास परीयोजना को शासन नीतीअंतर्गत
        भविष्यमे मंजूरी नही मिली तो इस स्थिती मे निवेशक को उस ही क्षेत्र के
        आसपास उतनेही निवेशमूल्य का भूखंड का आवंटन लिखकर देनेवाले / विकासक द्वारा
        किया जायेगा यह ग्राहक को मान्य व कबूल है| लिखकर देनेवाले / विकासक द्वारा
        लिखके लेनेवाले / निवेशक को सूचित तथा अवगत किया जाता है| की निवेश की सभी
        मासिक किस्ते सिर्फ {companyHindi(cp)}, नागपूर के नामसे ही प्रदान कर उक्त
        विकासक द्वारा निर्गमित रसीद प्राप्त करना अनिवार्य रहेगा यह ग्राहक को
        मान्य व कबूल है | किसी अन्य व्यक्ती / संस्था / एजन्सि/ निवेशक सलाहकार के
        नाम से / नामपर प्रदान हुई निवेश की कोई भी मासिक किस्ते लिखकर देनेवाले /
        विकासक पर कोई भी स्थिति मे बंधनकारक नही रहनेसे स्वीकार की नही जायेगी|
        पंजीकृत दस्ताऐवज / रजिस्ट्री बिक्री की मुदत आज तारीख से{" "}
        {value(data, "AGREEMENT_MUDAT_DATE")} तक दी गयी है| दिये हुये समय के
        अनुसार आपने प्रस्तावित परीयोजना मे निवेश किये हुए रक्कम के बदले / ऐवज मे
        बिक्री की संपूर्ण रक्कम देकर बिक्री करके ले और वह हम करके देंगे निवेश के
        तहत बिक्रीकी समयसीमा आपके तरफसे समाप्त होने पर यह सौदा हमेशा के लिए रद्द
        माना जायेगा| अगर आपके तरफसे सौदा रद्द हुआ तो आपको आवंटीत किया हुआ
        प्रस्तावित भूखंड / प्लॉट की निवेश के रूप मे भरी हुयी रक्कम मे से 30
        टक्के(%) रक्कम आवंटन रद्द मूल्य / हरजना के रूप मे काटकर / कपात कर वापस
        मिलेगी| निवेश की मासिक किस्त नही आने पर 200/- रुपये पेनॉल्टी प्रति माह
        शुल्क लगेगी| जो निवेशक / ग्राहक के नही भरणे पर बिक्री के समय ली जायेगी|
        ग्राहक की 3 मासिक किस्त नही आनेपर आपका प्रस्तावित भूखंड / प्लॉट बिना
        सूचित किये रद्द कर दिया जायेगा| अगर ग्राहक ने 3 साल के अंदर रजिस्ट्री न
        करने पर ग्राहक को रु. 5000/- प्रति माह दंड भरना अनिवार्य रहेगा| इस समक्ष
        यह करारनामा हम आज तारीख {value(data, "TODAY_DATE")} रोजी नागपूर रहिवासी
        लिखकर दी है और उस समक्ष सही की है| तीन साल समाप्त होने के पश्चात
        रजिस्ट्री नही करनेपर विकासक / प्रवर्तक को अतिरिक्त शुल्क जो निवेशक /
        ग्राहक को भरना अनिवार्य रहेगा| लिखकर लेनेवाले जो निवेशक / ग्राहक को
        नियमानुसार भूखंड / प्लॉट एग्रिमेंट और प्लॉट रसीद या इस व्यवहार से
        समबंधीत दस्ताऐवजोपर लिखे दोनो नियम लागू होंगे | इस करारनामे मे कुछ मतभेद
        आनेपर विद्यमान नागपूर न्यायालय अधिकार के कक्ष मे रहेगा|
        <br />
        <br />
        साक्षदार :
      </p>
      <Breaks count={4} />
      <table style={{ width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ width: "50%" }} />
            <td style={{ width: "50%" }}>
              <p
                className="agreep"
                style={{ fontSize: 16, textAlign: "center", margin: 0 }}
              >
                लिखके देनेवाला
                <br />
                <br />
                <br />
                <br />
                {cp === "1" ? (
                  <>
                    जय सच्चिदानंद रियालिटीज, नागपूर
                    <br />
                    (तर्फे, श्री. पंकज रामरावजी ठाकरे,)
                    <br />
                  </>
                ) : cp === "4" ? (
                  <>
                    सच्चिदानंद स्पेस रियालिटीज, नागपूर
                    <br />
                    (तर्फे, श्री. पंकज रामरावजी ठाकरे,)
                    <br />
                  </>
                ) : (
                  <>
                    सच्चिदानंद रियालिटीज, नागपूर
                    <br />
                    (तर्फे, श्री. प्रविण वामनराव भोयर,)
                    <br />
                  </>
                )}
                <br />
                लिखके लेनेवाला
                <br />
                <br />
                <br />
                <br />({upper(data, "NAME_DTL")})
              </p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function MasalaAgreement({ data }) {
  const cp = value(data, "CPCODE");
  return (
    <div id="GFG" className="agreement-document" lang="hi">
      <Breaks count={21} />
      <div className="text-center">
        <h2 style={{ fontSize: 22, textAlign: "center" }}>
          प्रस्तावित {value(data, "PROJECT_NAME")} मे निवेश के तहत{" "}
        </h2>
        <h1 style={{ fontSize: 28, textAlign: "center" }}>
          आवंटन का करार/बयनामा
        </h1>
      </div>
      <br />
      <br />
      <table style={{ width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ width: "10%" }} />
            <td style={{ width: "80%" }}>
              <p style={{ fontSize: 16, marginLeft: 125 }}>
                <span style={{ marginLeft: -125 }}>लिखके लेनेवाला - </span>
                <span>
                  {upper(data, "NAME_DTL")}
                  <br />
                  वय - {value(data, "AGE")} वर्षे व्यवसाय -{" "}
                  {value(data, "OCCUPATION")}
                  <br />
                  Adhar No. -{value(data, "AADHAR_NO")}
                  <br />
                  Mobile No. - {value(data, "MOBILE_NO")}
                  <br />
                  पत्ता - {upper(data, "ADDR")}
                  <br />
                </span>
              </p>
              <br />
              <p style={{ fontSize: 16, marginLeft: 125 }}>
                <span style={{ marginLeft: -125 }}>लिखके देनेवाला - </span>
                {cp === "1" ? (
                  <span>
                    जय सच्चिदानंद रियालिटीज, नागपूर
                    <br />
                    तर्फे : श्री. पंकज रामरावजी ठाकरे,
                    <br />
                    वय - 32 वर्षे व्यवसाय - BUSINESS
                    <br />
                    Aadhar No. [Aadhaar Redacted]
                    <br />
                    पत्ता - F/4, Sanchyani Complex, Trimurti Nagar, Nagpur
                    <br />
                  </span>
                ) : (
                  <span>
                    सच्चिदानंद रियालिटीज, नागपूर
                    <br />
                    तर्फे : श्री. प्रविण वामनराव भोयर,
                    <br />
                    वय - 43 वर्षे व्यवसाय - BUSINESS
                    <br />
                    Aadhar No. [Aadhaar Redacted]
                    <br />
                    पत्ता - F/4, Sanchyani Complex, Trimurti Nagar, Nagpur
                    <br />
                  </span>
                )}
              </p>
            </td>
            <td style={{ width: "10%" }} />
          </tr>
        </tbody>
      </table>
      <Breaks count={4} />
      <p className="agreep">
        &nbsp;&nbsp;&nbsp;सन {value(data, "AGREEMENT_YEAR")} साल मे सौदा लिखके
        देता हु की, हमारे मालकीयत मे आनेवाले मौजा - {value(data, "MAUJA")}{" "}
        प.ह.न. - {value(data, "PHN")} तालुका -{value(data, "TALUKA")} जिला -{" "}
        {value(data, "DISTRICT")} खसरा नं. - {value(data, "KHASARA")} मे आखे हुए
        ले-आऊट मे का प्लॉट नं.{value(data, "PLOT_NO")} जिसका कुल क्षेत्रफल{" "}
        {value(data, "AREA_SQ_FT")} चौ. फुट है यह प्लॉट रुपये{" "}
        {value(data, "RATE")}/- प्रति चौरस फुट के कुल रक्कम{" "}
        {money(data, "TOTAL_COST")}/- (
        {amountWords(numeric(data, "TOTAL_COST"))} Only) मे लिखके देने का सौदा
        हुआ. उस समश्र वह आज तारीख {value(data, "AGREEMENT_DATE")} बयान के लिए
        हुई रक्कम रू {money(data, "DOWN_PAYMENT")}/-(
        {amountWords(numeric(data, "DOWN_PAYMENT"))} नगद / चेक रक्कम प्राप्त
        हुई. प्लॉट की बची हुई रक्कम रू.{money(data, "BALANCE_AMOUNT")}/- (
        {amountWords(numeric(data, "BALANCE_AMOUNT"))} Only) आजसे रुपये{" "}
        {money(data, "EMI_AMOUNT")}/- (
        {amountWords(numeric(data, "EMI_AMOUNT"))} Only){" "}
        {value(data, "TENNURE")} मासिक किस्तो मे रजिस्ट्री के पहिले देने का तय
        हुआ रजिस्ट्री का खर्चा, लिखके लेनेवाले के तरफ रहेगा व उनको खुद को करना
        है| दिये हुये रेट मे संस्था N.A.T.P., डब्लू. बी.एम., रोड व डीर्माकेशन
        करके देंगे|
        <br />
        <br />
        प्रस्थावित भूखंड / प्लॉट की चर्तु:सिमा :<br />
        पूरब : {value(data, "EAST")}
        <br />
        पश्चिम : {value(data, "WEST")}
        <br />
        उत्तर : {value(data, "NORTH")}
        <br />
        दक्षिण : {value(data, "SOUTH")}
        <br />
        <br />
        नगर रचना कार्यालय के अनुसार ले आउट मंजुर करते समय प्लॉट का साईज एवं
        क्षेत्रफल कम जादा होने पर जादाकी रक्कम आपको देनी पडेगी. नगर रचना
        कार्यालयके नुसार प्लॉट नंबर मे बदल होनेपर बदला हुआ प्लॉट नं. मंजूर एवं
        कबूल करना पडेगा| यह लिखने लेणेवालेको बंधन कारक रहेगा| शासकिय नियमो नुसार
        सुविधा के लिए अतिरिक्त शुल्क ग्राहक को भरना /देना अनिवार्य होगा|
        <Breaks count={23} /> रजिस्ट्री बिक्री की मुदत आज तारीख से{" "}
        {value(data, "AGREEMENT_MUDAT_DATE")} तक दी गयी है दिये हुये समय के
        अनुसार आप बिक्री की संपूर्ण रक्कम देकर बिक्री करके ले और वह हम करके
        देंगे बिक्रिकी समयसीमा आपके तरफसे समाप्त होनेपर या आपको तरफसे सौदा रद्द
        हुआ तो आपके प्लॉट की भरी हुयी रक्कम में से 40% रक्कम काटकर मिलेंगी| तिन
        माह तक प्लॉट की मासिक किस्त नही आने पर आपका प्लॉट बिना सूचित किये रद्द
        कर दिया जायेगा| इस समक्ष यह करारनामा हम आज तारीख{" "}
        {value(data, "TODAY_DATE")} रोजी नागपुर रहिवासी लिखकर दि है और उस समक्ष
        सही की है| तिन साल के बाद रजिस्ट्री नही करनेपर संस्थामे अतिरिक्त शुल्क
        ग्राहक को भरणा अनिवार्य रहेगा | शासन के अनुसार अगर लेआउट रेरा (RERA) के
        अंतर्गत आता है तो आपको रूपये 80/- से 120/- तक प्रती स्क्वे.फि.
        डेव्हपमेन्ट चार्ज लिखके लेनेवालेको भरना अनिवार्य रहेगा |<br />
        <br />
        इस करारनामे मे कुछ मेतभेद आनेपर विद्दमान नागपूर न्यायालय अधिकार क्षेत्र
        मे रहेगा|
        <br />
        <br />
        साक्षदार :
      </p>
      <Breaks count={4} />
      <table style={{ width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ width: "50%" }} />
            <td style={{ width: "50%" }}>
              <p
                className="agreep"
                style={{ fontSize: 16, textAlign: "center", margin: 0 }}
              >
                लिखके देनेवाला
                <br />
                <br />
                <br />
                <br />
                {cp === "1" ? (
                  <span>
                    जय सच्चिदानंद रियालिटीज, नागपूर
                    <br />
                    (तर्फे, श्री. पंकज रामरावजी ठाकरे,)
                    <br />
                  </span>
                ) : (
                  <span>
                    सच्चिदानंद रियालिटीज, नागपूर
                    <br />
                    (तर्फे, श्री. प्रविण वामनराव भोयर,)
                    <br />
                  </span>
                )}
                <br />
                लिखके लेनेवाला
                <br />
                <br />
                <br />
                <br />({upper(data, "NAME_DTL")})
              </p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function DeedAgreement({ data, dreamCity = false }) {
  const cp = value(data, "CPCODE");
  const project = value(data, "PROJECT_CODE");
  const mvr = !dreamCity;
  const project17 = project === "17";
  const firstParty = mvr ? (
    project17 ? (
      <>
        <b>FIRST PARTY - M/S SACCHIDANAND REALITES,NAGPUR</b> a Proprietorship
        Firm acting through its
        <br />
        Proprietor <b>Shri . Pravin s/o Shri Wamanrao Bhoyar</b>
        <br />
        Aged about- 44 years, Occupation - BUSINESS, Aadhar No. [Aadhaar
        Redacted]
        <br />
        Address - F/4, Sanchyani Complex, Trimurti Nagar, Nagpur.440022
      </>
    ) : (
      <>
        <b>FIRST PARTY - M/S MOUNTAIN VIEW REALITES,NAGPUR</b> a Partnership
        Firm acting through its
        <br />
        Partner <b>Mr. Pankaj Ramraoji Thakre &amp; Others</b>
        <br />
        Aged about- 44 years, Occupation - BUSINESS, Aadhar No. [Aadhaar
        Redacted]
        <br />
        Address - F/4, Sanchyani Complex, Trimurti Nagar, Nagpur.440022
      </>
    )
  ) : cp === "4" ? (
    <>
      <b>FIRST PARTY - M/S SACCHIDANAND SPACES,NAGPUR</b> a Proprietorship Firm
      acting through its
      <br />
      Proprietor <b>Shri . Pankaj Ramraoji Thakre</b>
      <br />
      Aged about- 35 years, Occupation - BUSINESS, Aadhar No. [Aadhaar Redacted]
      <br />
      Address - F/4, Sanchyani Complex, Trimurti Nagar, Nagpur.440022
    </>
  ) : (
    <>
      <b>FIRST PARTY - M/S SACCHIDANAND REALITES,NAGPUR</b> a Proprietorship
      Firm acting through its
      <br />
      Proprietor <b>Shri . Pravin s/o Shri Wamanrao Bhoyar</b>
      <br />
      Aged about- 44 years, Occupation - BUSINESS, Aadhar No. [Aadhaar Redacted]
      <br />
      Address - F/4, Sanchyani Complex, Trimurti Nagar, Nagpur.440022
    </>
  );
  const signatureVendor = mvr ? (
    project17 ? (
      <>
        M/S SACCHIDANAND REALITES,NAGPUR a Proprietorship Firm acting through
        its Proprietor
        <br />
        <b>Shri. Pravin s/o Shri Wamanrao Bhoyar </b>
      </>
    ) : (
      <>
        M/S MOUNTAIN VIEW REALITES,NAGPUR a Partnership Firm acting through its
        Partner
        <br />
        <b>Mr. Pankaj Ramraoji Thakre &amp; Others </b>
      </>
    )
  ) : cp === "4" ? (
    <>
      M/S SACCHIDANAND SPACES,NAGPUR a Proprietorship Firm acting through its
      Proprietor
      <br />
      <b>Shri . Pankaj Ramraoji Thakre</b>
    </>
  ) : (
    <>
      M/S SACCHIDANAND REALITES,NAGPUR a Proprietorship Firm acting through its
      Proprietor
      <br />
      <b>Shri . Pravin s/o Shri Wamanrao Bhoyar</b>
    </>
  );
  return (
    <div id="GFG" className="agreement-document deed-doc" lang="en">
      <Breaks count={16} />
      <div className="text-center">
        <h1 style={{ fontSize: 30, textAlign: "center" }}>
          <u>
            <b>{value(data, "PROJECT_NAME")}</b>
          </u>
        </h1>
        <h1 style={{ fontSize: 28, textAlign: "center" }}>
          <u>
            <b>DEED OF ALLOTMENT</b>
          </u>
        </h1>
        <br />
        <h2 style={{ fontSize: 22, textAlign: "center" }}>
          <b>
            THIS DEED OF ALLOTMENT IS MADE ON THIS <u>{dateOrdinal(data)}</u> BY
            AND BETWEEN{" "}
          </b>
        </h2>
      </div>
      <br />
      <br />
      <table style={{ width: "100%" }}>
        <tbody>
          <tr>
            <td style={{ width: "100%" }}>
              <p style={{ fontSize: 16, marginLeft: 10 }}>
                <span>
                  {firstParty} hereinafter called as the{" "}
                  <b>“Developer Vendor ”</b> which expression shall unless
                  repugnant to the context or meaning thereof always mean and
                  include the said <b>“Developer Vendor ”</b> as well as its,
                  legal representatives, executors, administrators, successors
                  and assigns of the <b>One Part.</b>
                  <br />
                </span>
              </p>
              <div style={{ fontSize: 22, textAlign: "center" }}>
                <b>AND</b>
              </div>
              <p style={{ fontSize: 16, marginLeft: 10 }}>
                <span>
                  {dreamCity ? (
                    <>
                      <b>SECOND PARTY</b> -{upper(data, "NAME_DTL")}
                    </>
                  ) : (
                    <b>SECOND PARTY -{upper(data, "NAME_DTL")}</b>
                  )}
                  <br />
                  Aadhar No -{value(data, "AADHAR_NO")}, Aged about -{" "}
                  {value(data, "AGE")} years, Occupation -{" "}
                  {value(data, "OCCUPATION")} Mobile No. -{" "}
                  {value(data, "MOBILE_NO")}
                  <br />
                  Address - {upper(data, "ADDR")},hereinafter called as the{" "}
                  <b>“Allottee Purchaser ”</b> which expression shall unless
                  repugnant to the context or meaning thereof always mean and
                  include the said <b>“Allottee Purchaser”</b> as well as his
                  heirs, legal representatives, executors, administrators,
                  successors and assigns of the <b>Other Part.</b>
                  <br />
                </span>
              </p>
            </td>
          </tr>
        </tbody>
      </table>
      <Breaks count={5} />
      <div className="agreep">
        <b>WHEREAS</b>
      </div>
      <br />
      <p className="agreep">
        &nbsp;&nbsp;&nbsp;A. Land bearing SURVEY / KHASRA No. -{" "}
        {value(data, "KHASARA")}, of MOUZA - {value(data, "MAUJA")}, P. H. No. -{" "}
        {value(data, "PHN")}, together with all other easement rights
        appurtenant and belonging thereon, situated Tah –{" "}
        {value(data, "TALUKA")}, District – {value(data, "DISTRICT")}, which is
        more particularly described in the schedule of property hereunder
        written.
        <br />
        <br />
        B. The Developer Vendor has decided to subdivide the said land into
        smaller residential plots and proposed to carve out a Layout under the
        same and Style of<b>“ {value(data, "PROJECT_NAME")}”</b> consisting of
        residential Plots with {dreamCity && <>Damber roads, </>}amenities, open
        spaces, and other infrastructure
        {dreamCity && (
          <>
            , The Organization will provide NATP and demarcation at the given
            rate
          </>
        )}{" "}
        as detailed in Schedule I written hereunder.
        <br />
        <br />
        C. The Developer Vendor has decided to sell various plots in the
        proposed Layout on easy Equated Monthly Instalment ( EMI) payment basis
        for the ease and benefit of its proposed customers.
        <br />
        <br />
        D. The Allottees Purchaser has learned about the proposed Layout
        promoted by the Developer Vendor and has approached them to Purchase a
        Residential Plot in the said Layout.
        <br />
        <br />
      </p>
      <br />
      <h3 className="agreep">
        <u>
          <b>
            NOW THIS DEED OF ALLOTMENT WITNESETH THE TERMS AND CONDITIONS AGREED
            BETWEEN THE PARTIES APPEARING HERE IN BELOW.
          </b>
        </u>
      </h3>
      {/* <br /> */}
      <br />
      <br />
      <br />
      {mvr ? (
        <MvrTerms data={data} project17={project17} />
      ) : (
        <DreamCityTerms data={data} cp={cp} project={project} />
      )}
      <br />
      <br />
      <br />
     <h3 className="agreep">
  <u>
    <b>Schedule I Details of Layout and Amenities</b>
  </u>
</h3>

{mvr ? (
  <p className="agreep">
    {project17 ? <>1. Damber Road.</> : <>1. WBM Road.</>}
    <br />
    2. Common Electricity.
    <br />
    3. Common Club House.
    <br />
    4. Common Garden Area.
    <br />
    5. Common Swimming Pool.
    <br />
  </p>
) : (
  <>
    {/* <br /> */}
    <p className="agreep">
      1. Tar Roads.
      <br />
      2. Electricity Pole.
      {cp === "4" && (
        <>
          <br />
          3. Underground Sewage Pipeline.
        </>
      )}
    </p>
  </>
)}

{/* {mvr && <br />} */}
<br />
<br />
<h3 className="agreep">
  <u>
    <b>Schedule II Details of Plot</b>
  </u>
</h3>

<p className="agreep">
  EAST: {value(data, "EAST")}
  <br />
  West: {value(data, "WEST")}
  <br />
  North: {value(data, "NORTH")}
  <br />
  South: {value(data, "SOUTH")}
</p>

{/* Extra spacing removed */}
{/* <br /> */}
<br />
<br />
<p className="agreep">
  <b>
    IN WITNESS WHERE OF THE DEVELOPER VENDOR AND ALLOTTEE PURCHASER
    HEREINABOVE NAMED HAVE SETTHEIR RESPECTIVE HANDS AND SIGNED THIS DEED
    OF ALLOT AT{" "}
    <u>
      {value(data, "TODAY_DATE")} OF {value(data, "AGREEMENT_YEAR")}
    </u>{" "}
    IN PRESENCE OF THE ATTESTING WITNESSES SIGNING AS SUCH ON THE DAY
    FIRST ABOVE WRITTEN.
  </b>
</p>

<table className="deed-sig" style={{ width: "100%" }}>
  <tbody>
    <tr>
      <td style={{ width: "50%" }}>
        <p
          className="agreep"
          style={{ fontSize: 16, textAlign: "center", margin: 0 }}
        >
          <b>
            <u>WITNESS :</u>
          </b>
          <br />
          <br />
          1)_____________________
          <br />
          <br />
          <br />
          <br />
          2)_____________________
        </p>
      </td>

      <td style={{ width: "50%" }}>
        <p
          className="agreep"
          style={{ fontSize: 16, textAlign: "center", margin: 0 }}
        >
          <b>
            <u>PARTIES</u>
          </b>
          <br />
          <br />
          <b>
            <u>DEVELOPER VENDOR</u>
            <br />
            <br />
            <br />

          </b>
          <br />

          <br />
          {signatureVendor}
          <br />
            <br />
            <br />
          <br />
          <b>
            <u>ALLOTTEE PURCHASER</u>
            <br />
            <br />
          </b>

          <br />
          <br />
          <b>
            <u>({upper(data, "NAME_DTL")})</u>
          </b>
        </p>
      </td>
    </tr>
  </tbody>
</table>
    </div>
  );
}

function MvrTerms({ data, project17 }) {
  const plot = value(data, "PLOT_NO");
  const tenure = value(data, "TENNURE");
  const remaining = numeric(data, "TOTAL_COST") - numeric(data, "DOWN_PAYMENT");
  const ninetyPerc = roundToEven(remaining * 0.9);
  const tenPerc = roundToEven(remaining * 0.1);
  return (
    <p className="agreep">
      1) <b>THAT</b> the Developer Vendor has agreed to allot – sell and the
      Alottee – Purchaser has agreed to purchase Plot No {plot} admeasuring SQFT{" "}
      {value(data, "AREA_SQ_FT")} At the price of Rs.{value(data, "RATE")}/- per
      SQFT For a total consideration of Rs.{money(data, "TOTAL_COST")}/- (
      {amountWords(numeric(data, "TOTAL_COST"))} Only).
      <br />
      <br />
      2) <b>THAT</b> the Parties have agreed that sum of Rs.
      {money(data, "DOWN_PAYMENT")}/- (
      {amountWords(numeric(data, "DOWN_PAYMENT"))} Only) shall be paid as
      upfront/ down payment and the balance consideration of Rs.
      {money(data, "BALANCE_AMOUNT")}/- (
      {amountWords(numeric(data, "BALANCE_AMOUNT"))} Only){" "}
      {project17 ? (
        <>
          shall be payable 90% of the total amount Rs.{ninetyPerc}/- will be
          paid through EMI's over a period of {tenure} months, Rs.
          {money(data, "EMI_AMOUNT")}/- (
          {amountWords(numeric(data, "EMI_AMOUNT"))} Only) and the remaining 10%
          of the amount Rs.{tenPerc}/- shall be paid in the 4th year{" "}
          {value(data, "FOUTH_YEAR")}.
        </>
      ) : (
        <>
          shall be payable of Rs.{money(data, "EMI_AMOUNT")}/- (
          {amountWords(numeric(data, "EMI_AMOUNT"))} Only) over the period of{" "}
          {tenure} months .
        </>
      )}
      <br />
      <br />
      3) <b>THAT</b> the Parties have agreed that the EMI shall be payable of
      Every month starting from the {value(data, "EMI_START_DATE")} by way of
      cheque / Online payment / Card Payment into the designated Bank account of
      the Developer Vendor .<br />
      <br />
      4) <b>THAT</b> the Developer Vendor Covenants with the Allottee Purchaser.
      <br />
      <br />
      a) The Plot No {plot} is free from any encumbrances, lien, mortgage, gift,
      litigation, les-pendence, dispute, claim, charge of any party, authority,
      government department.
      <br />
      <br />
      b) The regular sanction of the layout shall be obtained from the competent
      authority within {tenure} months on or before{" "}
      {value(data, "AGREEMENT_MUDAT_DATE")} .<br />
      <br />
      {!project17 && (
        <>
          c) The Development works including marking of plots, laying of road
          for layout has commenced and shall be completed on{" "}
          {value(data, "AGREEMENT_MUDAT_DATE")}.<br />
          <br />
        </>
      )}
      {project17 ? (
        <>
          c) To incur and invest required funds for the development of the
          proposed layout.
          <br />
          <br />
          d) The sale deed/ conveyance deed for the Plot No {plot} shall be
          completed with {tenure} Months from the date of full and final payment
          by the Allottee Purchaser.
          <br />
          <br />
          e) To allot and provide in the nearby vicinity, an equivalent plot of
          value equivalent to the extent of sales consideration paid by the
          Allottee – Purchaser in the most unlikely event of the entire layout
          being shelved or cancelled in future period the time for any reason
          whatsoever.
          <br />
          <br />
          f) To compensate for any delay beyond 3 months in execution of the
          registered Sale / Conveyance Deed.
          <br />
          <br />
        </>
      ) : (
        <>
          d) To incur and invest required funds for the development of the
          proposed layout.
          <br />
          <br />
          e) The sale deed/ conveyance deed for the Plot No {plot} shall be
          completed with {tenure} Months from the date of full and final payment
          by the Allottee Purchaser.
          <br />
          <br />
          f) To allot and provide in the nearby vicinity, an equivalent plot of
          value equivalent to the extent of sales consideration paid by the
          Allottee – Purchaser in the most unlikely event of the entire layout
          being shelved or cancelled in future period the time for any reason
          whatsoever.
          <br />
          <br />
          g) To compensate for any delay beyond 3 months in execution of the
          registered Sale / Conveyance Deed.
          <br />
          <br />
        </>
      )}
      5) <b>THAT</b> the Allottee Purchaser Covenants with the Developer Vendor.
      <br />
      <br />
      a) He has examined the various documents, title deeds, sanctions and
      relevant papers and is fully satisfied with the same and entering into
      this deal with free and full knowledge, understanding, competence and
      capacity.
      <br />
      <br />
      b) He has visited and examined the actual location of the Layout.
      <br />
      <br />
      c) To pay the entire consideration in stipulated time and payment dates
      without any delay.
      <br />
      <br />
      d) To co-operate and enable the execution of the sale deed/ conveyance
      within 3 months upon completion of the payment .<br />
      <br />
      e) Not to mortgage, lien, gift, assign, transfer the allotted plot without
      the express and written permission of the Developer Vendor till full
      payment of consideration is made.
      <br />
      <br />
      f) Not to raise any dispute regarding change in plot number, its
      boundaries, change in size due to governmental reasons, order of Layout
      Sanction Authority, order of Local Development Authority, changes in DCR,
      changes in Development Regulations and Rules and shall accept such changes
      upon proper documentary explanation for the same.
      <br />
      <br />
      g) To accept the allotment of alternate Plot of value equivalent to the
      consideration paid in the most unlikely event of the present layout being
      cancelled or shelved.
      <br />
      <br />
      h) To provide all KYC documents, to pay the stamp duty and registration
      charges as applicable on the date of execution of Sale / Conveyance Deed.
      Pay legal fees, lawyer charges and incidental charges over and above the
      consideration amount.
      <br />
      <br />
      6) <b>THAT</b> in the event of occurrence Force Majeure events like earth
      quakes, civil war, riots, pandemic, breakdown of law and order, failure of
      government machinery the times contemplated for completing the sanction
      and development of the proposed layout as well as execution of registered
      sale / conveyance deed shall exclude the period for which such Force
      Majeure existed. Further during such times of Force Majeure the EMI
      payable by the Allottee Purchaser shall not be payable till such Force
      Majeure continues. There shall be no penalty for non payment of EMI during
      the said period.
      <br />
      <br />
      7) <b>THAT</b> the Developer Vendor reserves the right to cancel this
      allotment of Plot for non payment of EMI for 3 months or more. Upon such
      cancellation the a sum equivalent to 30% of the amount of consideration
      paid till the date of cancellation shall be deducted towards incidental
      charges, cost and losses.
      <br />
      <br />
      a) The plot will not be cancelled after the agreement period of 3 years
      ends.
      <br />
      <br />
      b) If the plot is cancelled, the money will be deposited in the account
      after 4 months after the file and documents arrive.
      <br />
      <br />
      8) <b>THAT</b> in the event of the Allottee Purchaser choosing to cancel
      the allotment of plot the he has to intimate the same in writing to the
      Developer Vendor. The Developer Vendor shall have the right to deduct a
      sum equivalent to 30% of the amount of consideration paid till the date of
      such cancellation towards incidental charges, cost and losses.
      <br />
      <br />
      9) <b>THAT</b> in the event of the Sale / Conveyance Deed being delayed by
      the Allottee without any sufficient reasons he shall be liable for payment
      of inconvenience and delay fees of Rs.5000/- Per month or any part thereof
      to the Developer Vendor.
      <br />
      <br />
      10)<b>THAT</b> this Deed of Allotment is subject to the Jurisdiction of
      the Competant Courts at Nagpur.
      <br />
      <br />
      11)Amenties Services will remain free till Dec 2026.
      <br />
      <br />
      {project17 ? (
        <>
          12) From {value(data, "AGREEMENT_MUDAT_DATE")}, you will have to pay
          annual maintenance charges as decided by the Society formed among the
          members, which shall be mandatory and payable by the concerned party.
        </>
      ) : (
        <>
          12) From {dateShowFor(data, 30)} you will have to pay Rs 3 - per year
          for amenities as per SQFT.
        </>
      )}
    </p>
  );
}

function DreamCityTerms({ data, cp, project }) {
  const plot = value(data, "PLOT_NO");
  const tenure = value(data, "TENNURE");
  return (
    <p className="agreep">
      1) <b>THAT</b> the Developer Vendor has agreed to allot – sell and the
      Alottee – Purchaser has agreed to purchase Plot No {plot} admeasuring SQFT{" "}
      {value(data, "AREA_SQ_FT")} At the price of Rs.{value(data, "RATE")}/- per
      SQFT For a total consideration of Rs.{money(data, "TOTAL_COST")}/- (
      {amountWords(numeric(data, "TOTAL_COST"))} Only).
      <br />
      <br />
      2) <b>THAT</b> the Parties have agreed that sum of Rs.
      {money(data, "DOWN_PAYMENT")}/- (
      {amountWords(numeric(data, "DOWN_PAYMENT"))} Only) shall be paid as
      upfront/ down payment and the balance consideration of Rs.
      {money(data, "BALANCE_AMOUNT")}/- (
      {amountWords(numeric(data, "BALANCE_AMOUNT"))} Only) shall be payable of
      Rs.{money(data, "EMI_AMOUNT")}/- (
      {amountWords(numeric(data, "EMI_AMOUNT"))} Only) over the period of{" "}
      {tenure} months .<br />
      <br />
      3) <b>THAT</b> the Parties have agreed that the EMI shall be payable of
      Every month starting from the {value(data, "EMI_START_DATE")} by way of
      cheque / Online payment / Card Payment into the designated Bank account of
      the Developer Vendor .<br />
      <br />
      4) <b>THAT</b> the Developer Vendor Covenants with the Allottee Purchaser.
      <br />
      <br />
      a) The Plot No {plot} is free from any encumbrances, lien, mortgage, gift,
      litigation, les-pendence, dispute, claim, charge of any party, authority,
      government department.
      <br />
      <br />
      b) The regular sanction of the layout shall be obtained from the competent
      authority within {tenure} months on or before{" "}
      {value(data, "AGREEMENT_MUDAT_DATE")} .<br />
      <br />
      c) The Development works including marking of plots, laying of road{" "}
      {cp !== "4" &&
        !["11", "14", "20"].includes(project) &&
        ", boundary wall and fencing"}{" "}
      has already commenced and shall be complete on or before{" "}
      {value(data, "AGREEMENT_MUDAT_DATE")}.<br />
      <br />
      d) To incur and invest required funds for the development of the proposed
      layout.
      <br />
      <br />
      e) The sale deed/ conveyance deed for the Plot No {plot} shall be
      completed with {tenure} Months from the date of full and final payment by
      the Allottee Purchaser.
      <br />
      <br />
      f) To allot and provide in the nearby vicinity, an equivalent plot of
      value equivalent to the extent of sales consideration paid by the Allottee
      – Purchaser in the most unlikely event of the entire layout being shelved
      or cancelled in future period the time for any reason whatsoever.
      <br />
      <br />
      g) To compensate for any delay beyond 3 months in execution of the
      registered Sale / Conveyance Deed.
      <br />
      <br />
      5) <b>THAT</b> the Allottee Purchaser Covenants with the Developer Vendor.
      <br />
      <br />
      a) He has examined the various documents, title deeds, sanctions and
      relevant papers and is fully satisfied with the same and entering into
      this deal with free and full knowledge, understanding, competence and
      capacity.
      <br />
      <br />
      b) He has visited and examined the actual location of the Layout.
      <br />
      <br />
      c) To pay the entire consideration in stipulated time and payment dates
      without any delay.
      <br />
      <br />
      d) To co-operate and enable the execution of the sale deed/ conveyance
      within 3 months upon completion of the payment .<br />
      <br />
      e) Not to mortgage, lien, gift, assign, transfer the allotted plot without
      the express and written permission of the Developer Vendor till full
      payment of consideration is made.
      <br />
      <br />
      f) Not to raise any dispute regarding change in plot number, its
      boundaries, change in size due to governmental reasons, order of Layout
      Sanction Authority, order of Local Development Authority, changes in DCR,
      changes in Development Regulations and Rules and shall accept such changes
      upon proper documentary explanation for the same.
      <br />
      <br />
      g) To accept the allotment of alternate Plot of value equivalent to the
      consideration paid in the most unlikely event of the present layout being
      cancelled or shelved.
      <br />
      <br />
      h) To provide all KYC documents, to pay the stamp duty and registration
      charges as applicable on the date of execution of Sale / Conveyance Deed.
      Pay legal fees, lawyer charges and incidental charges over and above the
      consideration amount.
      <br />
      <br />
      6) <b>THAT</b> in the event of occurrence Force Majeure events like earth
      quakes, civil war, riots, pandemic, breakdown of law and order, failure of
      government machinery the times contemplated for completing the sanction
      and development of the proposed layout as well as execution of registered
      sale / conveyance deed shall exclude the period for which such Force
      Majeure existed. Further during such times of Force Majeure the EMI
      payable by the Allottee Purchaser shall not be payable till such Force
      Majeure continues. There shall be no penalty for non payment of EMI during
      the said period.
      <br />
      <br />
      7) <b>THAT</b> the Developer Vendor reserves the right to cancel this
      allotment of Plot for non payment of EMI for 3 months or more. Upon such
      cancellation the a sum equivalent to 30% of the amount of consideration
      paid till the date of cancellation shall be deducted towards incidental
      charges, cost and losses.
      <br />
      <br />
      a) The plot will not be cancelled after the agreement period of 3 years
      ends.
      <br />
      <br />
      b) If the plot is cancelled, the money will be deposited in the account
      after 4 months after the file and documents arrive.
      <br />
      <br />
      8) <b>THAT</b> in the event of the Allottee Purchaser choosing to cancel
      the allotment of plot the he has to intimate the same in writing to the
      Developer Vendor. The Developer Vendor shall have the right to deduct a
      sum equivalent to 30% of the amount of consideration paid till the date of
      such cancellation towards incidental charges, cost and losses.
      <br />
      <br />
      9) <b>THAT</b> in the event of the Sale / Conveyance Deed being delayed by
      the Allottee without any sufficient reasons he shall be liable for payment
      of inconvenience and delay fees of Rs.5000/- Per month or any part thereof
      to the Developer Vendor.
      <br />
      <br />
      10)<b>THAT</b> this Deed of Allotment is subject to the Jurisdiction of
      the Competant Courts at Nagpur.
      <br />
      <br />
    </p>
  );
}

const Breaks = ({ count }) => (
  <>
    {Array.from({ length: count }, (_, index) => (
      <br key={index} />
    ))}
  </>
);

export { StandardAgreement, MasalaAgreement, DeedAgreement };
