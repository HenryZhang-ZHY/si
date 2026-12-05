import { View } from "nsh";
import { homeTab } from "../state/store";
import { DividendPage } from "../screens/DividendPage";
import { WatchPage } from "../screens/WatchPage";

/** 列表那一屏：自选还是季 K 买点。 */
export function HomeSwitch(props: { compact: () => boolean; onOpen: (code: string) => void; onAdd: () => void }) {
  return (
    <View>
      <If
        when={homeTab() === "dividend"}
        else={<WatchPage compact={props.compact} onOpen={props.onOpen} onAdd={props.onAdd} />}
      >
        <DividendPage compact={props.compact} onOpen={props.onOpen} onAdd={props.onAdd} />
      </If>
    </View>
  );
}
