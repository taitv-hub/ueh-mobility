// Device-only reports. No support server or dispatch integration is configured.
import { vehicles } from './data.js';

export const INCIDENTS_KEY = 'campus-link:incidents:v1';
export const LOCAL_REPORT_STATUS = 'Đã lưu báo cáo trên thiết bị, chưa gửi đến bộ phận hỗ trợ.';
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0,max) : '';
const validPosition = p => p && Number.isFinite(p.latitude) && Math.abs(p.latitude)<=90 &&
  Number.isFinite(p.longitude) && Math.abs(p.longitude)<=180;

export function createIncident(trip, input={}, now=Date.now()) {
  if (trip?.mode!=='ebike' || trip.status!=='riding') return {ok:false,error:'incidentRide'};
  const description=clean(input.description,1000), landmark=clean(input.landmark,200);
  if (!description) return {ok:false,error:'incidentDescription'};
  if (!validPosition(input.position) && !landmark) return {ok:false,error:'incidentLocation'};
  return {ok:true,report:{
    id:crypto.randomUUID(),tripId:trip.id,vehicleId:trip.vehicleId,created:now,
    description,landmark,category:clean(input.category,80),status:'device-only',
    ...(validPosition(input.position)?{position:{latitude:input.position.latitude,
      longitude:input.position.longitude,accuracy:Math.max(0,Number(input.position.accuracy)||0)}}:{})
  }};
}

export function restoreIncidents(raw, now=Date.now()) {
  try {
    const rows=JSON.parse(raw);
    if (!Array.isArray(rows)) return [];
    return rows.filter(r=>r && typeof r.id==='string' && typeof r.tripId==='string' &&
      vehicles.some(v=>v.id===r.vehicleId) && Number.isSafeInteger(r.created) && r.created<=now &&
      r.status==='device-only' && clean(r.description,1000) &&
      (validPosition(r.position)||clean(r.landmark,200))).slice(-50).map(r=>({
        id:clean(r.id,64),tripId:clean(r.tripId,32),vehicleId:r.vehicleId,created:r.created,
        description:clean(r.description,1000),landmark:clean(r.landmark,200),category:clean(r.category,80),status:'device-only',
        ...(validPosition(r.position)?{position:{latitude:r.position.latitude,longitude:r.position.longitude,
          accuracy:Math.max(0,Number(r.position.accuracy)||0)}}:{})
      }));
  } catch {return [];}
}
