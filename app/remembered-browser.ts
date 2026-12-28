// The remembered key is non-exportable, stored by structured clone in IndexedDB.
// It never enters localStorage, sessionStorage, or a server response.
export type BrowserKey={uid:string;key:CryptoKey;expires:number;browserSessionId:string}
const database='jeetrack.remember.v1'
const store='key'
const slot='current'

function open():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(database,1)
    req.onupgradeneeded=()=>req.result.createObjectStore(store)
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
    req.onblocked=()=>reject(new Error('Browser storage is unavailable.'))
  })
}

async function transaction<T>(mode:IDBTransactionMode,run:(s:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const db=await open()
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(store,mode)
      const req=run(tx.objectStore(store))
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=()=>reject(tx.error)
      tx.onerror=()=>reject(tx.error)
    })
  }finally{db.close()}
}

export async function getBrowserKey():Promise<BrowserKey|undefined>{
  return transaction('readonly',s=>s.get(slot))
}

export async function setBrowserKey(value:BrowserKey):Promise<void>{
  await transaction('readwrite',s=>s.put(value,slot))
}

export async function clearBrowserKey():Promise<void>{
  await transaction('readwrite',s=>s.delete(slot))
}

// Don't erase a different, newer sign-in saved by another tab.
export async function clearBrowserKeyIfMatches(record:BrowserKey):Promise<void>{
  const db=await open()
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite')
      const s=tx.objectStore(store)
      const req=s.get(slot)
      req.onsuccess=()=>{
        const current=req.result as BrowserKey|undefined
        if(current?.browserSessionId===record.browserSessionId)s.delete(slot)
      }
      tx.oncomplete=()=>resolve()
      tx.onabort=()=>reject(tx.error)
      tx.onerror=()=>reject(tx.error)
    })
  }finally{db.close()}
}


// Refresh only the still-current record, not another tab's replacement login.
export async function refreshBrowserKey(record:BrowserKey,expires:number):Promise<void>{
  if(!Number.isFinite(expires)||expires<=record.expires)return
  const db=await open()
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite')
      const s=tx.objectStore(store)
      const req=s.get(slot)
      req.onsuccess=()=>{
        const current=req.result as BrowserKey|undefined
        if(current?.browserSessionId===record.browserSessionId&&expires>current.expires)
          s.put({...current,expires},slot)
      }
      tx.oncomplete=()=>resolve()
      tx.onabort=()=>reject(tx.error)
      tx.onerror=()=>reject(tx.error)
    })
  }finally{db.close()}
}
