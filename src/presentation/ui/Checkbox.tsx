import { View } from "nsh";
import { Check, Icon } from "@/lib/ui/icons";
import { colors } from "@/lib/ui/theme";

/** 编辑态行尾的圆形勾选：未选是细圈，选中是墨底白勾。 */
export function Checkbox(props: { checked: () => boolean }) {
  return (
    <View
      accessibilityState={{ checked: props.checked() }}
      style={{
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: props.checked() ? 0 : 1.5,
        borderColor: "#ccd2d9",
        backgroundColor: props.checked() ? colors.primary : "transparent",
      }}
    >
      <If when={props.checked()}>
        <Icon icon={Check} size={14} tint="#ffffff" />
      </If>
    </View>
  );
}
