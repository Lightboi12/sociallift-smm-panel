const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function onRequestPost({request,env}){
 if(!env.RSS_API_KEY)return json({error:'Provider API key is not configured.'},503);
 let input;try{input=await request.json()}catch{return json({error:'Send a valid JSON request.'},400)}
 const order=String(input.order??'').trim();if(!/^\\d+$/.test(order))return json({error:'Enter a valid numeric provider order ID.'},400);
 try{
  const body=new URLSearchParams({key:env.RSS_API_KEY,action:'status',order});
  const upstream=await fetch('https://reallysimplesocial.com/api/v2',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body});
  let data;try{data=JSON.parse(await upstream.text())}catch{return json({error:'Provider returned an invalid status response.'},502)}
  if(!upstream.ok||data.error)return json({error:typeof data.error==='string'?data.error:'Could not retrieve order status.'},502);
  return json({status:data});
 }catch{return json({error:'Could not reach the service provider.'},502)}
}
