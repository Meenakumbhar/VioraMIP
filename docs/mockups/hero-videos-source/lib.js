const $=i=>document.getElementById(i);
const cl=x=>Math.max(0,Math.min(1,x)),io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,out=x=>1-Math.pow(1-x,4),back=x=>1+2.3*Math.pow(x-1,3)+1.3*Math.pow(x-1,2);
const p=(t,a,b,e=out)=>e(cl((t-a)/(b-a))),mix=(a,b,k)=>a+(b-a)*k;
const T=(id,s)=>$(id).style.transform=s,O=(id,v)=>$(id).style.opacity=v,wipe=(id,k)=>$(id).style.clipPath=`inset(-10% ${100-100*k}% -10% -2%)`;
