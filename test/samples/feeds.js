/* Shaped like what dbdcoupons.com and deadbyqueue.com returned on 2 Dec 2026 (shortened). */
exports.codesHtml = `<html><body><div class="coupon-grid" id="coupon-grid"></div>
<div class="content-section"><h2 class="section-title">Latest Active Codes:</h2><ul>
<li>"HARTSHORNE" – Bunny Ride Charm (Added: 30 November)</li>
<li>"NOTTODAY" – Spiked Bat Charm (Added: 11 November)</li>
<li>"DBDDY" – 200k Bloodpoints (Added: 30 October)</li></ul></div>
<script>
  const coupons = [
    { id: 0, priority: 5.2, title: "Bunny Ride Charm", desc: "", code: "HARTSHORNE", expires: "First of January 2027", type: ["charm"], isNew: true },
    { id: 1, priority: 5.1, title: "Spiked Bat Charm", desc: "", code: "NOTTODAY", expires: "6 December", type: ["charm"] },
    { id: 2, priority: 5.0, title: "200k Bloodpoints", desc: "", code: "DBDDY", expires: "31 December", type: ["bloodpoints"] },
    { id: 5, priority: 4.0, title: "Eyes in the Darkness Badge & Grasping Hallway Banner", desc: "Eyes in the Darkness Badge & Grasping Hallway Banner", code: "GRASPINGTHEDARKNESS", expires: "", type: ["badge","banner"] },
    { id: 8, priority: 3.0, title: "Frosty Eyes Killer Cosmetics", desc: "For all killers.", code: "IFLOOKSCOULDCHILL", expires: "", type: "cosmetic" },
    { id: 9, priority: 2.0, title: "Bad <b>tag</b> \\"quoted\\"", desc: "x", code: "BAD CODE!", expires: "", type: "charm" },
    { id: 52, priority: 0.0, title: "Rainbow Flag Charm", desc: "Classic rainbow pride.", code: "PRIDE ", expires: "  ", type: "charm" },
];
</script></body></html>`;
exports.queues = { lastupdated: '2026-12-01 21:30:36', lastupdated2: 1796160636, queues: { live: {
  'us-east-1': { killer: { time: '216' }, survivor: { time: '12' } }, 'eu-central-1': { killer: { time: '72' }, survivor: { time: '5' } },
  'ap-south-1': { killer: { time: '5' }, survivor: { time: '189' } }, 'sa-east-1': { killer: { time: '504' }, survivor: { time: '12' } } } } };
exports.regions = { lastupdated2: 1796159296, regions: { 'us-east-1': true, 'eu-central-1': true, 'ap-south-1': true, 'sa-east-1': true, 'us-east-2': false, 'eu-west-2': false } };
exports.incentives = [
  { branch: 'live', region: 'eu-central-1', killerPercentageIncentive: 0, survivorPercentageIncentive: 10, ratio: 3.39, refreshTime: 300 },
  { branch: 'live', region: 'us-east-1', killerPercentageIncentive: 0, survivorPercentageIncentive: 25, ratio: 2.94, refreshTime: 300 },
  { branch: 'live', region: 'ap-south-1', killerPercentageIncentive: 25, survivorPercentageIncentive: 0, ratio: 1, refreshTime: 300 },
  { branch: 'ptb', region: 'eu-central-1', killerPercentageIncentive: 99, survivorPercentageIncentive: 99 }];
exports.misc = { online: true, currentEvents: [], upcomingEvents: [{ name: 'Winter event', start: '1796745600', end: '1799164800' }, { name: 'Missing name', start: '1796745600', end: '1800979200' }] };
