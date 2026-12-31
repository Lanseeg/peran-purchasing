import {useId,useRef,useState} from "react";
import {useTranslation} from "react-i18next";
import {Check,TriangleAlert} from "lucide-react";

type Question={title:string;body:string;accept?:string;danger?:boolean};
export function useSettingsConfirm(){
  const {t}=useTranslation();
  const id=useId();
  const [question,set]=useState<Question>();
  const dialog=useRef<HTMLDialogElement>(null);
  const resolve=useRef<((answer:boolean)=>void)|null>(null);
  function finish(ok:boolean){
    dialog.current?.close();
    resolve.current?.(ok);
    resolve.current=null;
    set(undefined);
  }
  function ask(value:Question){
    if(!dialog.current||resolve.current)return Promise.resolve(false);
    set(value);
    dialog.current.showModal();
    return new Promise<boolean>(done=>{resolve.current=done;});
  }
  const prompt=<dialog ref={dialog} className="settings-confirm" aria-labelledby={id} aria-describedby={id+"body"}
    onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();e.stopPropagation();finish(false);}}>
    <h3 id={id}><TriangleAlert size={20}/>{question?.title}</h3>
    <p id={id+"body"}>{question?.body}</p>
    <div><button type="button" onClick={()=>finish(false)}>{t("cancel")}</button>
      <button type="button" className="primary" data-danger={question?.danger} onClick={()=>finish(true)}>
        <Check size={16}/>{question?.accept??t("settingsConfirm")}</button></div>
  </dialog>;
  return {ask,prompt};
}
