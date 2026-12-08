import { useEffect,useState } from 'react';
import { supabase } from './supabase';
export const courses=['Entradas','Pratos principais','Sobremesas'] as const;
export type MenuItem={id:string;name:string;description:string;course:typeof courses[number];price:number;active:boolean;sort_order:number;version:number};
export function useMenu(){
  const [items,setItems]=useState<MenuItem[]|null>(null),[error,setError]=useState(false);
  useEffect(()=>{
    if(!supabase)return;
    const client=supabase;let active=true,pending=false;
    const refresh=async()=>{
      if(pending)return;pending=true;
      try{
        const {data,error}=await client.from('menu_items').select('*').eq('active',true).order('sort_order').order('name');
        if(!active)return;if(error)throw error;setItems(data as MenuItem[]);setError(false);
      }catch{if(active)setError(true);}finally{pending=false;}
    };
    const focus=()=>{if(document.visibilityState==='visible')void refresh();};
    void refresh();const timer=window.setInterval(()=>void refresh(),15000);
    window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);
    return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
  },[]);
  return {items,error,configured:!!supabase};
}
