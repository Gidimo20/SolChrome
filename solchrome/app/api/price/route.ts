import { NextResponse } from 'next/server';
import { logError } from '@/lib/logger';
import { getCoinGeckoSolPrice } from '@/lib/coingecko';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const priceCacheTtlMs=10_000;
let cachedPrice=0, cachedAt=0, inFlight:Promise<number>|null=null;
export async function GET(){
  try{
    const now=Date.now();
    if(cachedPrice>0&&now-cachedAt<priceCacheTtlMs)return NextResponse.json({price:cachedPrice,source:'CoinGecko',checkedAt:new Date(cachedAt).toISOString()},{headers:{'Cache-Control':'no-store'}});
    if(!inFlight)inFlight=getCoinGeckoSolPrice().then(price=>{cachedPrice=price;cachedAt=Date.now();return price;}).finally(()=>{inFlight=null;});
    const price=await inFlight;
    return NextResponse.json({price,source:'CoinGecko',checkedAt:new Date(cachedAt).toISOString()},{headers:{'Cache-Control':'no-store'}});
  }catch(error){logError('price',error);return NextResponse.json({error:error instanceof Error?error.message:'CoinGecko SOL price unavailable'},{status:503});}
}
