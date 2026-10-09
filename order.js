const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function onRequestPost({request,env}){
 if(!env.RSS_API_KEY)return json({error:'Provider API key is not configured.'},503);
 // Safety lock: keep disabled until real customer authentication, order limits,
 // and secure verified payment/balance controls exist.
 if(env.ORDERING_ENABLED!=='true')return json({error:'Order submission is not enabled yet. Configure customer authentication and payment safeguards first.'},403);
 let input;try{input=await request.json()}catch{return json({error:'Send a valid JSON request.'},400)}
 const serviceId=String(input.service??'').trim(),link=String(input.link??'').trim(),quantity=Number(input.quantity);
 if(!/^\\d+$/.test(serviceId))return json({error:'Invalid service ID.'},400);
 if(!/^https?:\\/\\/\\S+$/i.test(link)||link.length>2000)return json({error:'Enter a valid target URL.'},400);
 if(!Number.isSafeInteger(quantity)||quantity<1)return json({error:'Quantity must be a positive whole number.'},400);
 try{
  const sb=new URLSearchParams({key:env.RSS_API_KEY,action:'services'});
  const sr=await fetch('https://reallysimplesocial.com/api/v2',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:sb});
  let catalog;try{catalog=JSON.parse(await sr.text())}catch{return json({error:'Provider returned an invalid service response.'},502)}
  if(!sr.ok||!Array.isArray(catalog))return json({error:'Could not validate the selected service.'},502);
  const svc=catalog.find(s=>String(s.service)===serviceId);if(!svc)return json({error:'Selected service not found. Refresh the catalogue.'},400);
  if(quantity<Number(svc.min)||quantity>Number(svc.max))return json({error:`Quantity must be between ${svc.min} and ${svc.max}.`},400);
  const body=new URLSearchParams({key:env.RSS_API_KEY,action:'add',service:serviceId,link,quantity:String(quantity)});
  const upstream=await fetch('https://reallysimplesocial.com/api/v2',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
  let data;try{data=JSON.parse(await upstream.text())}catch{return json({error:'Provider returned an invalid order response.'},502)}
  if(!upstream.ok||data.error||data.order==null)return json({error:typeof data.error==='string'?data.error:'Provider could not accept this order.'},502);
  return json({order:String(data.order),message:'Order accepted by provider.'},201);
 }catch{return json({error:'Could not reach the service provider.'},502)}
}
