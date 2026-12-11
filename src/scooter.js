import { parking, vehicles } from './data.js';
export function scanVehicle(code){const vehicle=vehicles.find(v=>v.code===code.trim());return vehicle?{ok:true,vehicle}:{ok:false,reason:'Mã xe không hợp lệ. Thử UEH-DEMO-XM-01.'}}
export function returnVehicle(ride,lot){if(!ride||ride.status!=='riding')return {ok:false,reason:'Chưa có lượt xe đang chạy.'};if(parking[ride.campus]?.id!==lot)return {ok:false,reason:'Bãi này chưa được phép trả cho hành trình.'};return {ok:true,ride:{...ride,status:'returned'}}}
