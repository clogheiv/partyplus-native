// Personal photos stay in this browser until a verified host saves the party.
// IndexedDB stores binary blobs without putting large base64 strings in the
// existing durable text draft. Upload preparation also strips source metadata.
const databaseName='partyplus.web.media.v1';
const storeName='images';
const sourceLimit=20_000_000;
export const partyPhotoLimit=1_500_000;
const photoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;
const heicBrands = ['heic', 'heix', 'hevc', 'hevx'];
const heifBrands = ['mif1', 'msf1'];
function hasPhotoBrand(bytes: Uint8Array, brands: string[]) {
 const readTag = (offset: number) => String.fromCharCode(...bytes.slice(offset, offset + 4));
 if (bytes.length < 16 || readTag(4) !== 'ftyp') return false;
 const boxSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
 if (boxSize < 16) return false;
 const tags = [readTag(8)];
 for (let offset = 16; offset + 4 <= Math.min(boxSize, bytes.length); offset += 4) tags.push(readTag(offset));
 if (tags.includes('avif') || tags.includes('avis')) return false;
 return tags.some(tag => brands.includes(tag));
}

export function validatePhotoHeader(bytes:Uint8Array,mime:string){
 const jpeg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 const png=bytes.slice(0,8).every((byte,index)=>byte===[137,80,78,71,13,10,26,10][index])&&bytes.length>=8;
 const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 if (mime === 'image/jpeg') return jpeg;
 if (mime === 'image/png') return png;
 if (mime === 'image/webp') return webp;
 if (mime === 'image/heic') return hasPhotoBrand(bytes, heicBrands);
 if (mime === 'image/heif') return hasPhotoBrand(bytes, [...heicBrands, ...heifBrands]);
 return false;
}
export function photoDimensions(width:number,height:number){
 if(!width||!height||width*height>48_000_000)throw Error('Choose a photo under 48 megapixels.');
 const scale=Math.min(1,1600/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
async function readPhoto(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
 try {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
 } catch {
  // Safari's image element may decode a camera photo even when ImageBitmap cannot.
  const url = URL.createObjectURL(file);
  try {
   const image = new Image();
   image.src = url;
   await image.decode();
   return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url) };
  } catch {
   URL.revokeObjectURL(url);
   throw Error('This browser could not open the photo. Try Safari on your iPhone or use a JPEG copy.');
  }
 }
}

export async function preparePartyPhoto(file:File):Promise<Blob>{
 if(file.size>sourceLimit)throw Error('Choose a photo under 20 MB.');
 const header = new Uint8Array(await file.slice(0, 128).arrayBuffer());
 const mime = (!file.type || file.type === 'application/octet-stream')
  ? photoTypes.find(type => validatePhotoHeader(header, type))
  : file.type;
 if (!mime || !validatePhotoHeader(header, mime)) throw Error('Choose a JPEG, PNG, WebP, or HEIC photo.');
 const image = await readPhoto(file.type === mime ? file : file.slice(0, file.size, mime));
 try{
  const size=photoDimensions(image.width,image.height);
  const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
  const context=canvas.getContext('2d');if(!context)throw Error('This browser could not prepare the photo. Try another browser.');
  context.fillStyle='#ffffff';context.fillRect(0,0,size.width,size.height);context.drawImage(image.source,0,0,size.width,size.height);
  for(const quality of [.86,.76,.66,.56]){
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(Error('The photo could not be prepared. Try another image.')),'image/jpeg',quality));
   if(blob.size<=partyPhotoLimit)return blob;
  }
  throw Error('This photo is still too large after resizing. Choose a simpler or smaller image.');
 }finally{image.close();}
}
function database():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(databaseName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(storeName,{keyPath:'key'});
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(Error('The photo draft could not be stored in this browser. Check available storage or choose gallery artwork.'));
 });
}
async function transact<T>(mode:IDBTransactionMode,action:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
 const db=await database();
 return new Promise((resolve,reject)=>{
  const transaction=db.transaction(storeName,mode);const request=action(transaction.objectStore(storeName));let result:T;
  request.onsuccess=()=>{result=request.result;};
  transaction.oncomplete=()=>{db.close();resolve(result);};
  transaction.onabort=transaction.onerror=()=>{db.close();reject(Error('The photo draft could not be saved. Check browser storage and try again.'));};
 });
}
const key=(partyId:string,imageId:string)=>partyId+':'+imageId;
export async function storeDraftPhoto(partyId:string,imageId:string,blob:Blob){await transact('readwrite',store=>store.put({key:key(partyId,imageId),blob}));}
export async function loadDraftPhoto(partyId:string,imageId:string):Promise<Blob|null>{const row=await transact('readonly',store=>store.get(key(partyId,imageId)));return row?.blob instanceof Blob?row.blob:null;}
export async function removeDraftPhoto(partyId:string,imageId:string){await transact('readwrite',store=>store.delete(key(partyId,imageId)));}
