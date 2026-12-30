export type PerkId = "marginalia" | "concordance" | "night-shift" | "cartographer" | "lectionary";

export type PerkDef = {
  id: PerkId;
  name: string;
  description: string;
  // Set while the perk has no effect yet: it is left out of new picks, but
  // stays defined so picks already spent on it still show by name.
  unfinished?: true;
};

export type SelectedPerk = {
  level: number;
  perkId: PerkId;
  selectedAt: string;
};
