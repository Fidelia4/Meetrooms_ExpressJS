import pool from '../configs/db.js';

/* ************* CONSTANTS ************* */
export const ACCESS_TOKEN_DURATION=15*60*1000
export const REFRESH_TOKEN_DURATION=60*60*1000
export const MONTHS_LONG_STRING = [
    "Janvier",
    "Février",
    "Mars",
    "Avril",
    "Mai",
    "Jun",
    "Juillet",
    "Août",
    "Septembre",
    "Octobre",
    "Nomvembre",
    "Décembre"
];
export const MONTHS_SHORT_STRING = [
    "Jan.",
    "Fév.",
    "Mar.",
    "Avr.",
    "Mai.",
    "Jun.",
    "Jui.",
    "Aoû.",
    "Sep.",
    "Oct.",
    "Nov.",
    "Déc."
];

export const generateID=async (lettersCount=2,numbersCount=4,onlyUppers=true)=> {
    let matricule;
    const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    do {
        let lettersCouple = '';
        for (let i = 0; i < lettersCount; i++) {
            lettersCouple += (letters+(onlyUppers?'':letters.toLowerCase())).charAt(Math.floor(Math.random() * letters.length*(onlyUppers?1:2)));
        }
        let numbersCouple = '';
        for (let i = 0; i < numbersCount; i++) {
            numbersCouple += Math.floor(Math.random() * 10);
        }
        matricule = lettersCouple + numbersCouple;
    } while ((await pool.query("SELECT COUNT(*) as total FROM users WHERE matricule=$1",[matricule]))?.rows[0]?.total>0);
    return matricule;
  }
/* ************* SIMPLE FUNCTIONS ************* */
export const getIpAddress=(req)=>{
    let ip=(req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress);
    if(ip=="::1") ip="127.0.0.1";
    return ip;
}
export const formatDecimal=(number,decimals=2)=>{ //2.550 => 2.54 why?
  console.log(number)
  number=number*(10**decimals);
  number=(""+number).split(".").length==1?number:(""+number).split(".")[0];
  number=number/(10**decimals);
  console.log(number)
  let parts=(""+number).split(".");
  console.log(parts)
  if(parts.length>1){
      while(parts[1][parts[1].length-1]=="0" && parts[1].length>0){
          parts[1]=parts[1].substring(0,parts[1].length-1);
      }
      return Number(parts[0]+"."+parts[1]);
  }else{
      return Number(parts[0]);
  }
}
export const getLastChars=(str,nChars=4,)=>{
  if(nChars<=0) return "";
  if (str?.length <= nChars) return str;
  const last4 = str.slice(-1*nChars);
  return last4;
}
export const formatDateToMySQL=(date=new Date())=>{
  if (!(date instanceof Date)) {
      return null;
  }
  const pad = (num) => String(num).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}
export const moneyExchange=(amount,origin_currency_usd_value=null,destination_currency_usd_value=null)=>{
  amount=Number(amount);
  if(origin_currency_usd_value==destination_currency_usd_value){
      return Number(amount.toFixed(2));
  }else {
      let amount_to_USD=amount/origin_currency_usd_value;
      return Number((amount_to_USD*destination_currency_usd_value).toFixed(2));
  }
}
export const getLastNMonths=(n,mysqlFormat=false)=>{
  if(!mysqlFormat){
      const months = [...MONTHS_LONG_STRING];
      const result = [];
      const today = new Date();
      
      for (let i = 0; i < n; i++) {
          let monthIndex = (today.getMonth() - i + 12) % 12; // Asegurar valores positivos
          result.unshift("{"+months[monthIndex]+"}"); // Agregar al inicio del array
      }
  
      return result;
  }else{
      const today = new Date();
      let months = [];

      for (let i = 0; i < n; i++) {
          let date = new Date(today.getFullYear(), today.getMonth() - i, 1);
          let formattedMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
          months.push(formattedMonth);
      }

      return months.reverse();
  }
}
export const getLastNDays=(n, mysqlFormat = false)=>{
  const options = { day: "numeric", month: "short" };
  const today = new Date();
  let days = [];

  for (let i = 0; i < n; i++) {
      let date = new Date();
      date.setDate(today.getDate() - i);

      if (mysqlFormat) {
          // Retornar en formato MySQL (YYYY-MM-DD)
          let mysqlDate = date.toISOString().split("T")[0]; // Extrae solo la parte de la fecha
          days.push(mysqlDate);
      } else {
          // Retornar en formato "12 Jul"
          let formattedDate = date.toLocaleDateString("es-ES", options);
          formattedDate = formattedDate.replace(/\b\w/g, c => c.toUpperCase()); // Capitalizar mes
          days.push(formattedDate);
      }
  }

  return days.reverse();
}
export const countElementsByDate=(datesArray, data)=>{
  return datesArray.map(date => data.filter(item => item.created_at.startsWith(date)).length);
}
export const sumAmountsByDate=(datesArray, data,column)=>{
  return datesArray.map(date => 
      data
          .filter(item => item.created_at.startsWith(date)) // Filtrar por fecha
          .reduce((sum, item) => sum + (item[column] || 0), 0) // Sumar los valores de amount
  );
}
export const parseUserAgent=(userAgent)=>{
    let browser, browser_version, os, os_version, device = "computer";

    // Detectar sistema operativo y versión
    if (/Windows NT 10.0/.test(userAgent)) { os = "Windows"; os_version = "10"; }
    else if (/Windows NT 6.3/.test(userAgent)) { os = "Windows"; os_version = "8.1"; }
    else if (/Windows NT 6.2/.test(userAgent)) { os = "Windows"; os_version = "8"; }
    else if (/Windows NT 6.1/.test(userAgent)) { os = "Windows"; os_version = "7"; }
    else if (/Mac OS X (\d+[\_\.\d]+)/.test(userAgent)) { 
        os = "MacOS";
        os_version = userAgent.match(/Mac OS X (\d+[\_\.\d]+)/)[1].replace(/_/g, "."); 
    }else if (/Android (\d+[\.\d]+)/.test(userAgent)) { 
        os = "Android";
        os_version = userAgent.match(/Android (\d+[\.\d]+)/)[1]; 
        device = "mobile";
    }else if (/iPhone OS (\d+[\_\.\d]+)/.test(userAgent)) { 
        os = "iOS";
        os_version = userAgent.match(/iPhone OS (\d+[\_\.\d]+)/)[1].replace(/_/g, "."); 
        device = "mobile";
    }else if (/iPad OS (\d+[\_\.\d]+)/.test(userAgent)) { 
        os = "iPadOS";
        os_version = userAgent.match(/iPad OS (\d+[\_\.\d]+)/)[1].replace(/_/g, "."); 
        device = "tablet";
    }else if (/Linux/.test(userAgent)) {
        os = "Linux"; os_version = "Unknown";
    }
    
    // Detectar navegador y versión
    if (/Chrome\/(\d+\.\d+)/.test(userAgent) && !/Edge|OPR|Edg/.test(userAgent)) {
        browser = "Chrome";
        browser_version = userAgent.match(/Chrome\/(\d+\.\d+)/)[1];
    }else if (/Firefox\/(\d+\.\d+)/.test(userAgent)) {
        browser = "Firefox";
        browser_version = userAgent.match(/Firefox\/(\d+\.\d+)/)[1];
    }else if (/Safari\/(\d+\.\d+)/.test(userAgent) && !/Chrome/.test(userAgent)) {
        browser = "Safari";
        browser_version = userAgent.match(/Version\/(\d+\.\d+)/)?.[1] || null;
    }else if (/OPR\/(\d+\.\d+)/.test(userAgent)) {
        browser = "Opera";
        browser_version = userAgent.match(/OPR\/(\d+\.\d+)/)[1];
    }else if (/Edg\/(\d+\.\d+)/.test(userAgent)) {
        browser = "Edge";
        browser_version = userAgent.match(/Edg\/(\d+\.\d+)/)[1];
    }else if (/MSIE (\d+\.\d+);/.test(userAgent)) {
        browser = "Internet Explorer";
        browser_version = userAgent.match(/MSIE (\d+\.\d+);/)[1];
    }else if (/Trident\/.*rv:(\d+\.\d+)/.test(userAgent)) {
        browser = "Internet Explorer";
        browser_version = userAgent.match(/Trident\/.*rv:(\d+\.\d+)/)[1];
    }else {
        browser = "Unknown";
        browser_version = null;
    }
    if (userAgent.toLowerCase().indexOf("postman")>=0) { os = "Postman"; }

    return {
        browser:browser||"Unknown",
        browser_version:browser_version||null,
        os:os||"Unknown",
        os_version:os_version||null,
        device:device||"Unknown"
    };
}
export const userBrowsersPercents=async (account_id,main_browsers)=>{
  let data=(await pool.query('SELECT * FROM traces WHERE account_id=$1',[account_id]))?.rows[0] || [];
  const mainBrowsers = main_browsers;
  const result = mainBrowsers.reduce((acc, browser) => {
      acc[browser] = 0;
      return acc;
  }, { others: 0 });
  const total = data.length;
  const counts = data.reduce((acc, obj) => {
      const browser = obj.browser.toLowerCase();
      acc[browser] = (acc[browser] || 0) + 1;
      return acc;
  }, {});
  let array=[];
  for (const [browser, count] of Object.entries(counts)) {
      const percentage = (count / total * 100).toFixed(2);
      if (mainBrowsers.includes(browser)) {
          result[browser] = parseFloat(percentage);
      } else {
          result.others += parseFloat(percentage);
      }
  }
  for(let i=0;i<Object.keys(result).length;i++){
      let key=Object.keys(result)[i];
      let value=Object.values(result)[i];
      if(key!="others"){
          array.push({name:key!="others"?key:"{CONFIGS.lang.content.Ax0000177}",percent:value})
      }
  }
  array=array.sort((a, b) => b.percent - a.percent);
  array.push({name:"{CONFIGS.lang.content.Ax0000177}",percent:result["others"]})
  return array;

}
export const calcDate=(days,date)=>{
  let newDate = date?new Date(date):new Date();
  newDate.setDate(newDate.getDate() + days);
  return newDate;
}
export const countSumByDates=(array, startDate, endDate, attr_sum, attr_filter="created_at")=>{
  let satrt = new Date(startDate);
  let end = new Date(endDate);
  let filtereds = array.filter(item => {
      let date = new Date(item[attr_filter]);
      return date >= satrt && date <= end;
  });
  let result = {
      count: filtereds.length,
      total: Number(filtereds.reduce((sum, item) => sum + item[attr_sum], 0)?.toFixed(2))
  };
  return result;
}