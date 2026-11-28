import { Text, View } from "nsh";
import { Segmented, SegmentedItem, SegmentedList } from "@/components/ui/segmented";
import { homeTab, setHomeTab } from "../lib/store";
import { DividendPage } from "./DividendPage";
import { HomePage } from "./HomePage";

/**
 * The home route: the favourites list or the dividend screen. A phone has no
 * sidebar to switch with, so it draws a segmented control above the list.
 */
export function HomeScreen(props: { compact: () => boolean; onOpen: (code: string) => void }) {
  return (
    <View class="gap-4">
      <If when={props.compact()}>
        <Segmented value={homeTab()} onValueChange={(value) => setHomeTab(value === "dividend" ? "dividend" : "watch")}>
          <SegmentedList fill>
            <SegmentedItem value="watch">自选</SegmentedItem>
            <SegmentedItem value="dividend">红利买点</SegmentedItem>
          </SegmentedList>
        </Segmented>
      </If>

      <If when={homeTab() === "dividend"} else={<HomePage compact={props.compact} onOpen={props.onOpen} />}>
        <DividendPage compact={props.compact} onOpen={props.onOpen} />
      </If>
    </View>
  );
}
