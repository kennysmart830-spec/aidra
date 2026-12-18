import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors, font } from "../theme";

const BRASS = "#C9A15C";

/** The mark: a single-storey "ɑ" with a brass dot above its stem, reading "ai". */
export function LogoMark({ size = 40, onDark = false }: { size?: number; onDark?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no">
      {onDark ? null : <Rect width={64} height={64} rx={18} fill={colors.evergreen} />}
      <Circle cx={28.5} cy={37} r={11} fill="none" stroke={colors.paper} strokeWidth={6} />
      <Path d="M42.5 27.5V48" stroke={colors.paper} strokeWidth={6} strokeLinecap="round" fill="none" />
      <Circle cx={42.5} cy={16.5} r={4.6} fill={BRASS} />
    </Svg>
  );
}

/** "Aidra" with the brass dot over the i. */
export function Wordmark({ size = 24, color = colors.ink }: { size?: number; color?: string }) {
  const text = { fontFamily: font.display, fontSize: size, lineHeight: size * 1.2, color };
  const dot = size * 0.165;
  return (
    <View style={styles.row} accessible accessibilityLabel="Aidra">
      <Text style={text}>A</Text>
      <View>
        <Text style={text}>ı</Text>
        <View
          style={{
            position: "absolute",
            top: size * 0.33,
            left: "50%",
            width: dot,
            height: dot,
            marginLeft: -dot / 2,
            borderRadius: dot / 2,
            backgroundColor: BRASS,
          }}
        />
      </View>
      <Text style={text}>dra</Text>
    </View>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <View style={styles.logo}>
      <LogoMark size={size} />
      <Wordmark size={Math.round(size * 0.7)} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end" },
  logo: { flexDirection: "row", alignItems: "center", gap: 10 },
});
