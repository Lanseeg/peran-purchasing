import {useEffect} from "react";
import {useTranslation} from "react-i18next";
import {languages} from "./i18n";

// Fast Refresh can keep the provider from before an import dictionary update.
export function useImportTranslation(){
  const translation=useTranslation();
  const {i18n}=translation;
  useEffect(()=>{
    for(const [language,resources] of Object.entries(languages)){
      const dictionary=resources.translation;
      const active=i18n.getResourceBundle(language,"translation");
      if(active!==dictionary&&Object.entries(dictionary).some(([key,value])=>active?.[key]!==value)){
        i18n.addResourceBundle(language,"translation",dictionary,true,true);
      }
    }
  },[i18n]);
  return translation;
}
