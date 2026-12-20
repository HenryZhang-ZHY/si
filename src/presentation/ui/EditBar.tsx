import { safeArea, View } from "nsh";
import { Button } from "@/components/ui/button";
import { colors } from "@/lib/ui/theme";
import { deleteSelected, selectedCodes } from "../state/store";

/** 编辑态底部条：取代标签栏/页面底部，一条「删除 N 只」。 */
export function EditBar(props: { compact: () => boolean }) {
  const count = () => selectedCodes().length;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        minHeight: 58,
        paddingLeft: 16,
        paddingRight: 16,
        paddingBottom: props.compact() ? safeArea().bottom : 0,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
      }}
    >
      <Button
        variant="destructive"
        size="sm"
        disabled={count() === 0}
        onPress={() => void deleteSelected()}
      >
        {`删除 ${count()} 只`}
      </Button>
    </View>
  );
}
