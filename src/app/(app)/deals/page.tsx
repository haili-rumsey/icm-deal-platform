import { DealList } from "./deal-list";
import { DEAL_VIEWS } from "./deal-views";

/** Active pipeline: BOV 1 through Under Contract. */
export default function ActiveDealsPage() {
  return <DealList current="active" views={[...DEAL_VIEWS]} />;
}
