'use strict';
/* Interconnect Studio Insight: charts and analysis for descriptive, explanatory and critical views of a network.
   const Insight = require('./insight')(Net);   // Net from the engine
   Insight.dashboard.run(g, { view: 'critical', theme: 'color' })  ->  { ctx, charts: [{ id, title, svg, csv }], reading, tiles }  */
module.exports = function attach(Net) {
  const I = {};
  ['analytics', 'live', 'charts', 'dashboard'].forEach(f => require('./' + f + '.js')(Net, I));
  return I;
};
