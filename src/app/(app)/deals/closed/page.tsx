import { DealList } from "../deal-list";
import { DEAL_VIEWS } from "../deal-views";

export default function ClosedDealsPage() {
  return <DealList current="closed" views={[...DEAL_VIEWS]} />;
}
