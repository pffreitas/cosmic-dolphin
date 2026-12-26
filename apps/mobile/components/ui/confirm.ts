import { Alert } from "react-native";

/**
 * One question before something that cannot be undone. Resolves true only for the named action.
 * If the act can be undone, do it and offer Undo in a Toast instead.
 */
export function confirm({ title, message, action, danger = false }: { title: string; message?: string; action: string; danger?: boolean }): Promise<boolean> {
  return new Promise(resolve => Alert.alert(title, message, [
    { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
    { text: action, style: danger ? "destructive" : "default", onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));
}
