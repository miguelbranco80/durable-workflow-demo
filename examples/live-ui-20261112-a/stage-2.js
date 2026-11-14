const offers = load("supplierOffers");
const eligible = offers.filter(o => o.certified === true && o.deliveryDays <= 5 && o.totalEUR <= 1100);
if (eligible.length === 0) {
  await tools.progress({stage:"blocked",message:"No offer meets all three requirements. No order has been placed."});
  return {status:"no_eligible_offer"};
}
eligible.sort((a,b) => a.totalEUR-b.totalEUR || a.deliveryDays-b.deliveryDays);
const chosen = eligible[0];
await tools.presentView({
  title:"Supplier recommendation — 10 units",
  summary:`Recommend ${chosen.supplier}: 10 certified units for EUR ${chosen.totalEUR}, delivery in ${chosen.deliveryDays} days. This is the only offer meeting all requirements, with EUR ${1100-chosen.totalEUR} remaining in budget. Approval is required before placing the local simulated order; no real purchase will be made.`,
  columns:["Supplier","Total for 10 units","Delivery","Certified","Assessment"],
  rows:offers.map(o => [o.supplier,`EUR ${o.totalEUR}`,`${o.deliveryDays} days`,o.certified?"Yes":"No",o.certified && o.deliveryDays <= 5 && o.totalEUR <= 1100 ? "Recommended — meets all requirements" : [!o.certified?"Not certified":null,o.deliveryDays>5?"Exceeds five-day deadline":null,o.totalEUR>1100?"Over budget":null].filter(Boolean).join("; ")])
});
await tools.progress({stage:"awaiting_approval",message:`Birch is the only qualifying offer: EUR 1,080 for 10 certified units, delivery in four days. Awaiting your approval; no order placed.`});
const decision = JSON.parse(await tools.approval({supplier:chosen.supplier,totalEUR:chosen.totalEUR,reason:"10 certified units, delivery in 4 days, EUR 1,080 total (EUR 20 under budget). Atlas takes 9 days; Cedar is not certified. Approval authorizes a local simulated order only."}));
if (decision.status !== "approved") {
  await tools.progress({stage:"not_ordered",message:"Approval was not granted. No order has been placed."});
  return {status:"not_ordered",decision};
}
const order = JSON.parse(await tools.placeOrder({supplier:chosen.supplier,totalEUR:chosen.totalEUR}));
text({supplier:chosen.supplier, totalEUR:chosen.totalEUR, deliveryDays:chosen.deliveryDays, order});
store("supplierOrderOutcome",order);
