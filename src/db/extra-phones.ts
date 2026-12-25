export function additionalPhones(input:unknown,error="INVALID_SUPPLIER"){
  if(input===undefined)return undefined;
  if(!Array.isArray(input)||input.some(n=>typeof n!=="string"||!n.trim()||n.length>50||/\p{Cc}/u.test(n)))throw Error(error);
  return input.map(n=>n.trim());
}
