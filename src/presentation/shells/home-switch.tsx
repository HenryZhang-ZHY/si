import { View } from "nsh";
import { homeTab } from "../state/store";
import { DividendPage } from "../screens/DividendPage";
import { WatchPage } from "../screens/WatchPage";

/** 列表那一屏：自选还是季 K 买点。 */
export function HomeSwitch(props: { compact: () => boolean; onOpen: (code: string) => void; onAdd: () => void }) {
  return (
    <View style={{ width: "100%", minWidth: 0 }}>
      {/* 两个标签页都保持挂载，切回来时筛选和展开状态还在。 */}
      <View style={{ display: homeTab() === "watch" ? "flex" : "none", width: "100%", minWidth: 0 }}>
        <WatchPage compact={props.compact} onOpen={props.onOpen} onAdd={props.onAdd} />
      </View>
      <View
        style={{
          display: homeTab() === "dividend" ? "flex" : "none",
          width: "100%",
          minWidth: 0,
        }}
      >
        <DividendPage compact={props.compact} onOpen={props.onOpen} onAdd={props.onAdd} />
      </View>
    </View>
  );
}
