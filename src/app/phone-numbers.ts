import {getCountries,getCountryCallingCode,parsePhoneNumberFromString} from "libphonenumber-js/min";

export const countries=getCountries();
export function withPrefix(raw:string,prefix:string){
  const input=raw.trim();
  if(!input||!prefix.trim()||prefix==="+"||prefix==="00"||input.startsWith("+"))return input;
  const code=prefix.trim().replace(/^(\+|00)/,"").split(" ")[0];
  const id=countries.find(c=>getCountryCallingCode(c)===code&&prefix.endsWith(" "+c))
    ??countries.find(c=>getCountryCallingCode(c)===code);
  const parsed=id&&parsePhoneNumberFromString(input,{defaultCountry:id,extract:false});
  return parsed&&!parsed.ext&&parsed.countryCallingCode===code?parsed.number:"+"+code+" "+input;
}
export function phonesOf(row?:{phone?:string|null;extraPhones?:string[]}){
  return [row?.phone,...(row?.extraPhones??[])].filter((n):n is string=>!!n);
}
