/**
 * Mongoose plugin that adds explicit demo-data tracking fields to a schema.
 *
 * Ensures strict:true schemas retain `isDemoData` and `demoSeedBatch` so demo
 * records can be positively identified and safely reset without pattern matching.
 */
module.exports = function demoMarkerPlugin(schema) {
  schema.add({
    isDemoData: { type: Boolean, default: false, index: true },
    demoSeedBatch: { type: String, default: null, index: true },
  });
};

