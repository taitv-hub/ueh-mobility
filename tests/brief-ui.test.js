import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTripView} from '../src/trip-view.js';
import {route,fleet,seatLayout,hold,board,ticketQR,alight,selectBike,unlock,dock} from '../src/mobility.js';
import {roomById,vehicles,parking} from '../src/data.js';
import {planCampusRoute} from '../src/campus-nav.js';

const banned=/Vé mô phỏng|Mã xe mẫu|Bản mô phỏng|Dữ liệu mô phỏng|\(mẫu\)|Xe và bãi là dữ liệu mẫu|Không điều khiển khóa thật|Vị trí xe được mô phỏng|Vùng nét cam là hành lang|Vị trí, thời gian và số chỗ/;
test('Every actual journey phase exposes one primary action, natural copy and opt-in guidance in both directions',()=>{
  for(const origin of ['E302','A.201']) for(const mode of ['flex','ebike']) {
    const plan=route(origin,origin==='E302'?'A.201':'E302',mode),flex=mode==='flex',now=Date.now();
    const rows=flex?fleet(plan,now):[];
    const bus=rows.find(b=>!b.isFull&&b.pickupClosesAt>now+12000)||rows.find(b=>!b.isFull);
    const seat=bus?seatLayout(bus).find(s=>s.kind==='free').id:'';
    const bike=vehicles.find(b=>b.campus===roomById(origin).campus);
    const walk=flex?hold(plan,bus.id,seat,now).trip:selectBike(plan,bike.id,now).trip;
    const ride=flex?board(walk,ticketQR(walk),bus.id,now).trip:unlock(walk,bike.code,now).trip;
    const room=flex?alight(ride).trip:dock(ride,parking[roomById(plan.room).campus].id).trip;
    for(const [stage,trip] of [['plan',null],['walk',walk],['ride',ride],['room',room],['done',{...room,status:'done'}]]) {
      const point=roomById(stage==='walk'?plan.origin:plan.room);
      const nav=planCampusRoute({roomId:point,direction:stage==='walk'?'from_room':'to_room',transportMode:mode});
      const ctx={plan,trip,stage,flex,walk:stage==='walk',rows,bus,bike,seat,room:point,nav,floor:point.floor,scene:'2d',access:'Thang máy',notice:'',serviceNotice:stage==='plan'?'Chế độ trải nghiệm: thao tác được lưu trên thiết bị, chưa kết nối hệ thống vận hành.':''};
      const html=renderTripView(ctx);
      assert.equal((html.match(/class="primary"/g)||[]).length,1,origin+'/'+mode+'/'+stage);
      assert.doesNotMatch(html,banned);
      assert.match(html,/data-help-bubble hidden/);
      assert.equal(html.includes('class="service-notice"'),stage==='plan');
      if(stage==='ride') {
        assert.match(html,/id="osm-map"/);
        assert.equal(html.includes('data-action="incidentOpen"'),!flex);
        const reporting=renderTripView({...ctx,incidentOpen:true});
        assert.equal(reporting.includes('id="incident-description"'),!flex);
      }
    }
  }
});
