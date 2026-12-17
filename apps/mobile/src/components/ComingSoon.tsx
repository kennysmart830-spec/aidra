import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, font } from "../theme";

/** Placeholder for a tab whose screen is designed but not built yet. */
export function ComingSoon({ title, line }: { title: string; line: string }) {
  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.body}>
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        <Text style={styles.line}>{line}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  body: { padding: 20, paddingTop: 24, gap: 8 },
  title: { fontFamily: font.display, fontSize: 30, color: colors.ink },
  line: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: colors.inkSecondary },
});
