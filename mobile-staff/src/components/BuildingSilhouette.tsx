import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, {
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

interface Props {
  opacity?: number;
}

export default function BuildingSilhouette({ opacity = 0.85 }: Props) {
  return (
    <View style={[styles.wrap, { opacity }]} pointerEvents="none">
      <Svg viewBox="0 0 420 230" width="100%" height="100%">
        <Defs>
          <LinearGradient id="buildingFade" x1="210" y1="15" x2="210" y2="230" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#10B981" stopOpacity="0.20" />
            <Stop offset="70%" stopColor="#0F172A" stopOpacity="0.7" />
            <Stop offset="100%" stopColor="#070B14" stopOpacity="0" />
          </LinearGradient>
          <LinearGradient id="lineGrad" x1="80" y1="30" x2="340" y2="210" gradientUnits="userSpaceOnUse">
            <Stop offset="0%" stopColor="#34D399" stopOpacity="0.38" />
            <Stop offset="50%" stopColor="#22D3EE" stopOpacity="0.28" />
            <Stop offset="100%" stopColor="#6366F1" stopOpacity="0.08" />
          </LinearGradient>
        </Defs>

        {/* Side High-Rise Towers */}
        <Path d="M10 220V105H52V78H96V220H10Z" fill="url(#buildingFade)" />
        <Path d="M324 220V74H368V102H410V220H324Z" fill="url(#buildingFade)" />

        {/* Left & Right Mid Towers */}
        <Rect x="86" y="88" width="60" height="132" rx="4" fill="url(#buildingFade)" stroke="url(#lineGrad)" strokeWidth="0.9" />
        <Rect x="274" y="82" width="60" height="138" rx="4" fill="url(#buildingFade)" stroke="url(#lineGrad)" strokeWidth="0.9" />

        {/* Center Landmark Building */}
        <Rect x="154" y="46" width="112" height="174" rx="6" fill="url(#buildingFade)" stroke="url(#lineGrad)" strokeWidth="1.1" />
        <Rect x="176" y="32" width="68" height="14" rx="3" fill="#0F172A" fillOpacity="0.75" stroke="url(#lineGrad)" strokeWidth="1" />

        {/* Vertical Window Lines */}
        <G stroke="#34D399" strokeOpacity="0.22" strokeWidth="1">
          <Line x1="176" y1="56" x2="176" y2="215" />
          <Line x1="198" y1="56" x2="198" y2="215" />
          <Line x1="222" y1="56" x2="222" y2="215" />
          <Line x1="244" y1="56" x2="244" y2="215" />
        </G>

        {/* Illuminated Floor Accent Strips */}
        <G>
          <Rect x="168" y="62" width="84" height="5" rx="1.5" fill="#34D399" fillOpacity="0.26" />
          <Rect x="168" y="80" width="84" height="5" rx="1.5" fill="#22D3EE" fillOpacity="0.24" />
          <Rect x="168" y="98" width="84" height="5" rx="1.5" fill="#34D399" fillOpacity="0.26" />
          <Rect x="168" y="116" width="84" height="5" rx="1.5" fill="#22D3EE" fillOpacity="0.24" />
          <Rect x="168" y="134" width="84" height="5" rx="1.5" fill="#34D399" fillOpacity="0.26" />
          <Rect x="168" y="152" width="84" height="5" rx="1.5" fill="#22D3EE" fillOpacity="0.24" />
          <Rect x="168" y="170" width="84" height="5" rx="1.5" fill="#34D399" fillOpacity="0.26" />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 40,
    height: 230,
  },
});
