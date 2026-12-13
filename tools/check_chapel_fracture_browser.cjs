// Compatibility entry point: the selective fracture test now exercises total
// absorption, the statue, the final slab, the player and restoration.
process.env.TOTAL_QUALITY??=process.env.FRACTURE_QUALITY||'mid';
process.env.TOTAL_PROFILE??=process.env.FRACTURE_PROFILE||'base';
process.env.TOTAL_REDUCED??=process.env.FRACTURE_REDUCED||'0';
if(process.env.FRACTURE_ONLY_AFTER||process.env.FRACTURE_DETAILS_ONLY)process.env.TOTAL_ONLY_AFTER='1';
require('./check_chapel_total_browser.cjs');
