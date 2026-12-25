import {useMemo,useState} from "react";
import {useTranslation} from "react-i18next";
import {Chart} from "./Chart";
import {periods,type Period,type HistoryRow} from "./order-history";

export function ItemHistory({history,currency}:{history:HistoryRow[];currency:string}){
  const {t,i18n}=useTranslation();
  const [period,group]=useState<Period>("month");
  const [counts,toggle]=useState(false);
  const [index,select]=useState<number>();
  const lang=i18n.language;
  const {rows,format}=useMemo(()=>{
    const money=new Intl.NumberFormat(lang,{style:"currency",currency});
    const date=new Intl.DateTimeFormat(lang,{year:"numeric",month:"short",timeZone:"UTC"});
    const ordersLabel=(n:number)=>t("historyOrders",{count:n});
    const format=(value:number)=>counts?ordersLabel(value):money.format(value);
    const rows=periods(history,currency,period).map(({year,month,amount,orders,lines},index)=>{
      const label=period==="year"?String(year):period==="quarter"?
        t("historyQ")+Math.ceil(month/3)+" "+year:date.format(new Date(Date.UTC(year,month-1,1)));
      return {index,label,value:counts?orders:amount,color:"#3cbcb2",
        note:(counts?money.format(amount):ordersLabel(orders))+" · "+t("historyLines",{count:lines})};
    });
    return {rows,format};
  },[history,currency,lang,t,period,counts]);
  if(!rows.length)return null;
  const current=rows[index??rows.length-1]??rows[rows.length-1];
  return <section className="pp-history">
    <div><strong>{t("historyTitle")}</strong>
      <select aria-label={t("historyPeriod")} value={period} onChange={e=>{group(e.target.value as Period);select(undefined);}}>
        {(["month","quarter","year"] as const).map(key=><option key={key} value={key}>{t("history_"+key)}</option>)}
      </select>
    </div>
    <div className="source-tabs">
      <button aria-pressed={!counts} onClick={()=>toggle(false)}>{t("abcSpend")} · {currency}</button>
      <button aria-pressed={counts} onClick={()=>toggle(true)}>{t("historyCount")}</button>
    </div>
    <Chart title={t("historyTitle")+" · "+t(counts?"historyCount":"abcSpend")} mode="trend" integer={counts} rows={rows} format={format} visit={select}/>
    <div>
      <select aria-label={t("historyInspect")} value={current.index} onChange={e=>select(+e.target.value)}>
        {rows.map(r=><option key={r.index} value={r.index}>{r.label}</option>)}
      </select>
      <output><b>{format(current.value)}</b> · {current.note}</output>
    </div>
    <small>{t("historyNote")}</small>
  </section>;
}
