// One independently reviewed battle per (field, anomaly revision, solo opponent).
// Never derive eligibility from presence of an implementation or from preview runs.
export interface FieldCertificate {field:string;effect:string;monster:string;proof:string}
export const fieldCertificates:readonly FieldCertificate[]=[
  {field:'FIELD_001',effect:'field-space-sanctuary@1',monster:'monster001',proof:'space-entry+escape:FIELD_001@1'},
  {field:'FIELD_001',effect:'field-space-collapse@1',monster:'monster001',proof:'space-entry+escape:FIELD_001@1'},
]
