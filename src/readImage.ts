export async function readImage(file:File,size=512,crop=true){
  if(file.size>10*1024*1024 || !/^image\/(png|jpeg|webp)$/.test(file.type))throw Error();
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  const scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height));
  canvas.width=crop?size:Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=crop?size:Math.max(1,Math.round(bitmap.height*scale));
  const side=Math.min(bitmap.width,bitmap.height);
  if(crop)canvas.getContext("2d")!.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,size,size);
  else canvas.getContext("2d")!.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return crop?canvas.toDataURL("image/jpeg",.9):canvas.toDataURL("image/webp",.82);
}
