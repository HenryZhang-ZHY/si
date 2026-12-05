import { signal, Text, View } from "nsh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { colors } from "@/lib/ui/theme";
import type { ImportReport } from "../../application/import";
import { extractSymbolCodes } from "../../domain/symbol-code";
import type { ImportProgress } from "../state/store";

/**
 * 批量导入：粘一段代码进来，一行一个也行，逗号空格隔开也行。
 *
 * 导入时盖住输入框显示进度；失败的逐条列出来，全成功就直接关掉。
 */
export function ImportSymbols(props: {
  hint: string;
  placeholder?: string;
  run: (text: string, onProgress: (progress: ImportProgress) => void) => Promise<ImportReport>;
  onClose: () => void;
}) {
  const draft = signal("");
  const busy = signal(false);
  const progress = signal<ImportProgress | null>(null);
  const report = signal<ImportReport | null>(null);

  const codes = () => extractSymbolCodes(draft());
  const ready = () => !busy() && codes().length > 0;

  async function submit() {
    if (!ready()) return;
    const total = codes().length;
    busy.set(true);
    report.set(null);
    progress.set({ done: 0, total });
    try {
      const result = await props.run(draft(), (value) => progress.set(value));
      report.set(result);
      draft.set("");
      if (result.failed.length === 0 && result.added.length > 0) props.onClose();
    } catch (error) {
      report.set({
        added: [],
        failed: [{ code: "—", reason: error instanceof Error ? error.message : String(error) }],
        skipped: 0,
      });
    } finally {
      busy.set(false);
      progress.set(null);
    }
  }

  const summary = () => {
    const result = report();
    if (result === null) return "";
    const parts: string[] = [];
    if (result.added.length > 0) parts.push(`加入 ${result.added.length} 只`);
    if (result.skipped > 0) parts.push(`跳过 ${result.skipped} 只（已经在清单里）`);
    if (result.failed.length > 0) parts.push(`失败 ${result.failed.length} 只`);
    return parts.length > 0 ? parts.join(" · ") : "没有可导入的代码";
  };

  return (
    <View class="gap-3">
      <Text class="text-xs text-muted-foreground">{props.hint}</Text>

      <Input
        value={draft()}
        onChange={(event) => draft.set(event.value)}
        onSubmit={() => void submit()}
        placeholder={props.placeholder ?? "整段粘进来就行，能认出 6 位代码：\n\n- 银行\n\t- 601939 建设银行\n\t- 601398 工商银行"}
        multiline
        grow={4}
        maxLength={6000}
        // 不设 keyboardType：安卓上数字键盘（numbers-and-punctuation）会过滤掉非数字字符，
        // 粘一整段 markdown 进去只剩一串数字。这里要的就是随便什么文本。
        keyboardType="default"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <View class="flex-row items-center gap-2">
        <Text class="text-xs text-muted-foreground">
          {busy() && progress() !== null
            ? `正在导入 ${progress()!.done}/${progress()!.total}…`
            : codes().length > 0
              ? `识别到 ${codes().length} 个代码`
              : draft() !== ""
                ? "没找到 6 位股票代码"
                : "代码、列表、表格都能直接粘"}
        </Text>
        <View class="flex-1" />
        <Button onPress={() => void submit()} busy={busy()} disabled={!ready()}>
          {`导入 ${codes().length} 只`}
        </Button>
      </View>

      <If when={report() !== null}>
        <View class="gap-1">
          <Text class="text-xs font-medium" style={{ color: colors.foreground }}>
            {summary()}
          </Text>
          <Each of={report()?.failed ?? []} key={(item: { code: string; reason: string }) => item.code}>
            {(item) => (
              <Text class="text-xs" style={{ color: colors.warning }}>
                {`${item().code}：${item().reason}`}
              </Text>
            )}
          </Each>
        </View>
      </If>
    </View>
  );
}
