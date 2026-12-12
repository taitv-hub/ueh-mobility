import {test} from 'node:test';
import assert from 'node:assert/strict';
import {consumeHelpHandoff,helpForAction} from '../src/help-tour.js';
test('Help is closed unless a prior explicit help/link action hands it over once',()=>{
 const entries=new Map(); const storage={getItem:k=>entries.get(k),removeItem:k=>entries.delete(k)};
 assert.equal(consumeHelpHandoff(storage),false);
 entries.set('ueh-mobility-help-handoff','1'); assert.equal(consumeHelpHandoff(storage),true);
 assert.equal(consumeHelpHandoff(storage),false);
 assert.equal(consumeHelpHandoff({getItem(){throw Error('blocked');}}),false);
});
test('Guidance follows only the accepted current action, with no independent timer',()=>{
 assert.match(helpForAction('book'),/Giữ chỗ/);
 assert.match(helpForAction('sampleTicket'),/lên xe/);
 assert.match(helpForAction('alight'),/xuống xe/);
 assert.match(helpForAction('return'),/đúng bãi/);
 assert.equal(helpForAction('book'),helpForAction('book'));
});
