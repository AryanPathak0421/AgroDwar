import { TurboModule, TurboModuleRegistry } from 'react-native';

/** The print page of Android, where "Save as PDF" is one of the printers. See PrintModule.kt. */
export interface Spec extends TurboModule {
  /** `name` becomes the name of the file. */
  print(name: string, html: string): Promise<void>;
}

/** Null where it was not built, such as on an iPhone. */
export default TurboModuleRegistry.get<Spec>('NativePrint');
