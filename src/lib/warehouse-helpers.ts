export function formatWarehouse(w: any) {
  let linkedPartnersParsed = [];
  try { linkedPartnersParsed = w.linkedPartners ? JSON.parse(w.linkedPartners) : []; } catch {}
  let preApprovalParamsParsed = [];
  try { preApprovalParamsParsed = w.preApprovalParams ? JSON.parse(w.preApprovalParams) : []; } catch {}
  let itemTagsParsed = { approvedAcr: [], unapprovedAcr: [] };
  try { itemTagsParsed = w.itemTags ? JSON.parse(w.itemTags) : { approvedAcr: [], unapprovedAcr: [] }; } catch {}
  let machineTagsParsed = [];
  try { machineTagsParsed = w.machineTags ? JSON.parse(w.machineTags) : []; } catch {}
  let nomenclatureParsed = [];
  try { nomenclatureParsed = w.nomenclature ? JSON.parse(w.nomenclature) : []; } catch {}

  return {
    id: w.id,
    siteId: w.siteId,
    site_id: w.siteId,
    name: w.name,
    code: w.code,
    type: w.type,
    org_role: w.orgRole || 'SUB_WAREHOUSE',
    orgRole: w.orgRole || 'SUB_WAREHOUSE',
    is_stock_holding: w.isStockHolding ?? true,
    isStockHolding: w.isStockHolding ?? true,
    linked_partners: linkedPartnersParsed,
    linkedPartners: linkedPartnersParsed,
    mrn_to_issue: w.mrnToIssue,
    mrnToIssue: w.mrnToIssue,
    rack_tracking: w.rackTracking,
    rackTracking: w.rackTracking,
    costing_calculation: w.costingCalculation,
    costingCalculation: w.costingCalculation,
    bundle_tracking: w.bundleTracking,
    bundleTracking: w.bundleTracking,
    enable_rack_selection_inward: w.enableRackSelectionInward,
    enableRackSelectionInward: w.enableRackSelectionInward,
    pre_approval_params: preApprovalParamsParsed,
    preApprovalParams: preApprovalParamsParsed,
    item_tags: itemTagsParsed,
    itemTags: itemTagsParsed,
    booked_quantity: (itemTagsParsed as any)?.stockDefaults?.booked_quantity ?? '',
    reorder_level_threshold: (itemTagsParsed as any)?.stockDefaults?.reorder_level_threshold ?? '',
    maximum_capacity: (itemTagsParsed as any)?.stockDefaults?.maximum_capacity ?? '',
    machine_tags: machineTagsParsed,
    machineTags: machineTagsParsed,
    common_prefix: w.commonPrefix,
    commonPrefix: w.commonPrefix,
    nomenclature: nomenclatureParsed,
    is_deleted: w.isDeleted,
    created_at: w.createdAt,
    updated_at: w.updatedAt,
    site: w.site,
  };
}
