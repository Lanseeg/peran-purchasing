// Synthetic public fixtures. No customer export or account data.
const sites = [
  ["Iroise Micro", "12 allée du Silicium, 29200 Brest", "Anna Le Roy", "EN 9100", "Electronics"],
  ["Penn Circuit", "6 rue des Circuits, 35000 Rennes", "Jules Castel", "ISO 9001", "Electronics"],
  ["Armor Motion", "18 quai des Pignons, 56100 Lorient", "Nora Tanguy", "IATF 16949", "Machining"],
  ["Ker Connect", "7 impasse des Broches, 44000 Nantes", "Evan Leduc", "ISO 14001", "Hardware"],
  ["Arvor Précision", "9 voie des Alliages, 29000 Quimper", "Mia Robin", "EN 9100", "Machining"],
  ["Orion Fixings", "4 allée des Rivets, 56000 Vannes", "Alex Colin", "ISO 9001", "Hardware"],
  ["Splann Logistics", "2 rue des Transits, 29600 Morlaix", "Elise Simon", "ISO 14001", "Logistics"],
  ["Kerné Lab", "5 place des Mesures, 22300 Lannion", "Léo Martin", "ISO/IEC 17025", "Services"],
];
export const vendors = sites.map(([name,address,contact,certificate,category],i)=>({
  name,address,contact,certificate,category,email:"contact"+(i+1)+"@peran.example",
  id:"FR-DEMO-"+(100+i),expiry:"2028-"+String(i+1).padStart(2,"0")+"-28"
}));
const ranges = [
  ["E-IC", "MCU Cortex M4", "CAN transceiver", "DC/DC 24 V", "ADC 16 bit", "Power MOSFET"],
  ["M-AL", "Housing 7075", "Drive shaft", "Mounting plate", "Flange 316L", "Heat sink"],
  ["H-CN", "Connector M12", "Shielded cable", "Terminal block", "Screw M4", "Spring clip"],
  ["L-FR", "Express freight", "Road freight", "Air freight"],
  ["S-QA", "EMC test", "Calibration", "Thermal test"]
];
export const products = ranges.flatMap(([code,...names],i)=>names.map((part,j)=>({
  name:code+"-0"+(j+1)+" · "+part,category:vendors[[0,2,3,6,7][i]].category,
  customer:j%2?"Atlas Mobility":"Noroît Systems",spec:"QPL-"+code+"-0"+(j+1),
  revision:"R"+(2+j),qualified:"2024-0"+(j+1)+"-12"
})));

export const demoLines = Object.freeze([2025,2026,2027].flatMap((year,y)=>
  Array.from({length:12},(_,m)=>products.map((article,i)=>{
    const partners=vendors.filter(v=>v.category===article.category);
    const vendor=partners[(m+i+y)%4===0?partners.length-1:0];
    const volume=11+((m*7+i*13+y*3)%17)+(m===10?8:0);
    const cents=Math.round(185000*volume*(1+y*.08)/(i+2));
    return Object.freeze({year,month:m+1,supplier:vendor.name,item:article.name,category:article.category,cents});
  })).flat()
));
