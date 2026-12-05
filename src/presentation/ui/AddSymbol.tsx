import { signal, Text, View } from "nsh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus } from "@/lib/ui/icons";
import type { AddResult } from "../../application/dto";
import { colors } from "@/lib/ui/theme";


/** 添加表单：一个代码框、一个按钮、一句失败原因。放在 sheet 里用。 */
export function AddSymbol(props: {
  add: (input: string) => Promise<AddResult>;
  onAdded: (code: string) => void;
  label?: string;
  placeholder?: string;
  /** 表单上方的一句说明。 */
  hint?: string;
}) {
  const draft = signal("");
  const line = signal("");
  const busy = signal(false);

  async function submit() {
    if (busy()) return;
    busy.set(true);
    line.set("");
    const result = await props.add(draft());
    busy.set(false);
    if (result.ok) {
      draft.set("");
      props.onAdded(result.code);
      return;
    }
    line.set(result.reason ?? "没能添加这个代码");
  }

  return (
    <View class="gap-3">
      <If when={(props.hint ?? "") !== ""}>
        <Text class="text-xs text-muted-foreground">{props.hint ?? ""}</Text>
      </If>
      <View class="flex-row items-center gap-2">
        <View style={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          <Input
            value={draft()}
            onChange={(event) => draft.set(event.value)}
            onSubmit={() => void submit()}
            placeholder={props.placeholder ?? "股票代码，如 600036"}
            maxLength={12}
            keyboardType="numbers-and-punctuation"
          />
        </View>
        <View style={{ flexShrink: 0 }}>
          <Button onPress={() => void submit()} icon={Plus} busy={busy()}>
            {props.label ?? "添加"}
          </Button>
        </View>
      </View>
      <If when={line() !== ""}>
        <Text class="text-xs" style={{ color: colors.warning }}>
          {line()}
        </Text>
      </If>
    </View>
  );
}
