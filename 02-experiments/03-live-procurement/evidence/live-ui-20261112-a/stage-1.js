await tools.progress({stage:"review",message:"I’ll compare offers for 10 certified units delivered within five days, up to EUR 1,100, then request your approval before placing a simulated order."});
const evidence = JSON.parse(await tools.offers({}));
store("supplierOffers", evidence);
text(evidence);
