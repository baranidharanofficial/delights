import { requireSection } from "@/lib/auth/session";
import { getMaterials, getRecentMovements } from "@/lib/shop/materials";

import PosShell from "../shell";
import InventoryScreen from "./inventory-screen";

export default async function InventoryPage() {
  const user = await requireSection("/pos/inventory");
  const [materials, movements] = await Promise.all([
    getMaterials(),
    getRecentMovements(),
  ]);

  return (
    <PosShell user={user} current="/pos/inventory" subtitle="Inventory">
      <InventoryScreen materials={materials} movements={movements} />
    </PosShell>
  );
}
