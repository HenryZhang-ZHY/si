import type { Settings } from "../dto";

/** 设置与界面偏好（均线、作废开关、上次标签页）的持久化端口。 */
export interface SettingsRepository {
  read(): Promise<Settings>;
  write(settings: Settings): Promise<void>;
}
