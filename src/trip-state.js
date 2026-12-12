// One presentation state for both vehicle types. These functions never book or confirm a ride.
import { vehicles } from './data.js';

export function journeyUI(state, { rider, hasRoomOrigin = true, originCampus = 'E', full = false } = {}) {
  const flex = state.mode === 'flex';
  const status = rider?.status;
  const arrived = flex ? status === 'alighted' : state.stage === 'returned';
  const isRiding = flex ? status === 'boarded' : state.stage === 'riding';
  const isWalking = !arrived && !isRiding && (flex ? status === 'held' : state.journeyLeg === 1);
  const currentStage = state.arrived ? 'done' : arrived ? 'room' : isRiding ? 'ride' : isWalking ? 'walk' : 'plan';
  let primaryAction;
  if (currentStage === 'done') primaryAction = { action: 'newTrip', label: 'Tìm chuyến khác' };
  else if (arrived) primaryAction = { action: 'arriveDoor', label: 'Đã đến cửa phòng' };
  else if (isRiding) primaryAction = flex
    ? { action: 'alight', label: 'Xác nhận xuống xe' }
    : { action: 'return', label: 'Xác nhận trả xe' };
  else if (flex) primaryAction = status === 'held'
    ? { action: 'sampleTicket', label: 'Xác nhận lên xe' }
    : { action: 'book', label: 'Giữ chỗ', disabled: full };
  else if (!isWalking && hasRoomOrigin) primaryAction = { action: 'beginWalk', label: 'Đi bộ tới bãi xe' };
  else primaryAction = { action: 'sampleVehicle', value: vehicles.find(v => v.campus === originCampus)?.code, label: 'Xác nhận nhận xe' };
  return { currentStage, isWalking, isRiding, stageNumber: arrived ? 3 : isRiding ? 2 : 1, primaryAction };
}

export const hasActiveJourney = state => Boolean(state.activeTicket || state.ride || state.arrived);
