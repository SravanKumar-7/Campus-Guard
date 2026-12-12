import React from 'react';
import {
  Dimensions,
  Image,
  Keyboard,
  LayoutChangeEvent,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
  StyleProp,
} from 'react-native';
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';
import { COLORS, DARK_COLORS, FONTS, ThemePalette } from '../constants/theme';

export const ThemeUIContext = React.createContext<{ darkMode: boolean; colors: ThemePalette }>({
  darkMode: false,
  colors: COLORS,
});

export function useThemeUI() {
  return React.useContext(ThemeUIContext);
}

export function useAutoScrollFocusedInput(
  scrollRef: React.RefObject<any>,
  scrollYRef: React.MutableRefObject<number>,
  kbHeight: number
): () => void {
  const scrollFocusedIntoView = React.useCallback(() => {
    if (kbHeight <= 0 || !scrollRef.current) return;
    const focused = (TextInput as any)?.State?.currentlyFocusedInput?.();
    if (!focused?.measureInWindow) return;
    const winH = Dimensions.get('window').height;
    focused.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      const safeBottom = winH - kbHeight - 26;
      if (y + h > safeBottom) {
        const nextY = Math.max(0, (scrollYRef.current || 0) + (y + h - safeBottom));
        scrollRef.current?.scrollTo({ y: nextY, animated: true });
      } else if (y < 70 && (scrollYRef.current || 0) > 0) {
        const nextY = Math.max(0, (scrollYRef.current || 0) - (80 - y));
        scrollRef.current?.scrollTo({ y: nextY, animated: true });
      }
    });
  }, [kbHeight, scrollRef, scrollYRef]);

  React.useEffect(() => {
    if (kbHeight <= 0) return;
    const t1 = setTimeout(scrollFocusedIntoView, 90);
    const t2 = setTimeout(scrollFocusedIntoView, 260);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [kbHeight, scrollFocusedIntoView]);

  return scrollFocusedIntoView;
}

export function useKeyboardHeight(): number {
  const [kbHeight, setKbHeight] = React.useState(0);
  React.useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEvt, (e) => {
      setKbHeight(e.endCoordinates?.height || 0);
    });
    const s2 = Keyboard.addListener(hideEvt, () => {
      setKbHeight(0);
    });
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);
  return kbHeight;
}

let nextGradSeq = 1;

export const GradientBox: React.FC<{
  colors: string[];
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
  children?: React.ReactNode;
}> = ({ colors, style, borderRadius = 0, children }) => {
  const gradIdRef = React.useRef<string>('');
  if (!gradIdRef.current) {
    gradIdRef.current = `cgGrad${nextGradSeq++}`;
  }
  const gradId = gradIdRef.current;
  const [size, setSize] = React.useState<{ w: number; h: number }>({ w: 0, h: 0 });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0 && (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5)) {
      setSize({ w: width, h: height });
    }
  };

  return (
    <View
      onLayout={onLayout}
      style={[
        {
          backgroundColor: colors[0],
          overflow: 'hidden',
          borderRadius,
        },
        style,
      ]}
    >
      {size.w > 0 && size.h > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: size.w,
            height: size.h,
          }}
        >
          <Svg width={size.w} height={size.h}>
            <Defs>
              <SvgGradient id={gradId} x1="0" y1="0" x2={size.w} y2={size.h} gradientUnits="userSpaceOnUse">
                {colors.map((c, idx) => (
                  <Stop
                    key={idx}
                    offset={colors.length === 1 ? '0' : String(idx / (colors.length - 1))}
                    stopColor={c}
                  />
                ))}
              </SvgGradient>
            </Defs>
            <Rect x={0} y={0} width={size.w} height={size.h} fill={`url(#${gradId})`} />
          </Svg>
        </View>
      ) : null}
      {children}
    </View>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ children, style }) => {
  const { colors } = useThemeUI();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.line },
        style,
      ]}
    >
      {children}
    </View>
  );
};

export const Tag: React.FC<{
  label: string;
  tone?: 'default' | 'High' | 'Escalated' | 'Medium' | 'Low' | 'Resolved';
  style?: StyleProp<ViewStyle>;
}> = ({ label, tone = 'default', style }) => {
  const { darkMode, colors } = useThemeUI();
  const bg =
    tone === 'High' || tone === 'Escalated'
      ? colors.redBg
      : tone === 'Medium'
        ? colors.amberBg
        : tone === 'Low' || tone === 'Resolved'
          ? colors.greenBg
          : darkMode
            ? DARK_COLORS.slateBg
            : '#f1f1ed';
  const color =
    tone === 'High' || tone === 'Escalated'
      ? colors.red
      : tone === 'Medium'
        ? colors.amber
        : tone === 'Low' || tone === 'Resolved'
          ? colors.green
          : darkMode
            ? DARK_COLORS.inkDark
            : '#374151';

  return (
    <View style={[styles.tag, { backgroundColor: bg }, style]}>
      <Text style={[styles.tagText, { color }]}>{label}</Text>
    </View>
  );
};

export const Avatar: React.FC<{
  name: string;
  photo?: string | null;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}> = ({ name, photo, size = 'md', inverted = false }) => {
  const dim = size === 'sm' ? 38 : size === 'lg' ? 84 : 44;
  const fontSize = size === 'sm' ? 14 : size === 'lg' ? 32 : 17;
  const letter = (name || 'S').trim()[0]?.toUpperCase() || 'S';

  return (
    <View
      style={[
        styles.avatar,
        {
          width: dim,
          height: dim,
          borderRadius: dim / 2,
          backgroundColor: inverted ? '#ffffff' : COLORS.inkDark,
          borderWidth: size === 'lg' ? 3 : 0,
          borderColor: inverted ? 'rgba(255,255,255,0.4)' : COLORS.lineAlt,
        },
      ]}
    >
      {photo ? (
        <Image source={{ uri: photo }} style={{ width: dim, height: dim, borderRadius: dim / 2 }} />
      ) : (
        <Text
          style={{
            color: inverted ? COLORS.primary : '#ffffff',
            fontFamily: FONTS.sansBold,
            fontSize,
          }}
        >
          {letter}
        </Text>
      )}
    </View>
  );
};

export const AppButton: React.FC<{
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'red' | 'ok' | 'dark';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({ title, onPress, variant = 'primary', small = false, disabled = false, style }) => {
  const { darkMode, colors } = useThemeUI();
  const padV = small ? 9 : 13;
  const padH = small ? 13 : 16;
  const minH = small ? 36 : 46;
  const fontSize = small ? 13 : 14.5;

  if (variant === 'ghost') {
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.8}
        style={[
          styles.ghostBtn,
          {
            backgroundColor: darkMode ? colors.surfaceMuted : '#ffffff',
            borderColor: colors.line,
            minHeight: minH,
            paddingVertical: padV,
            paddingHorizontal: padH,
            alignSelf: small ? 'auto' : 'stretch',
            opacity: disabled ? 0.5 : 1,
          },
          style,
        ]}
      >
        <Text style={[styles.ghostBtnText, { color: darkMode ? colors.ink : '#34405e', fontSize }]}>{title}</Text>
      </TouchableOpacity>
    );
  }

  const gradColors =
    variant === 'red'
      ? [COLORS.redBright, COLORS.redDark]
      : variant === 'ok'
        ? [COLORS.greenBright, '#07865f']
        : variant === 'dark'
          ? ['#0f172a', '#1e293b']
          : ['#5548ed', '#7644e8'];

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={[{ alignSelf: small ? 'auto' : 'stretch', opacity: disabled ? 0.55 : 1 }, style]}
    >
      <GradientBox
        colors={gradColors}
        borderRadius={12}
        style={{
          minHeight: minH,
          paddingVertical: padV,
          paddingHorizontal: padH,
          alignItems: 'center',
          justifyContent: 'center',
          width: small ? undefined : '100%',
        }}
      >
        <Text style={[styles.primaryBtnText, { fontSize }]}>{title}</Text>
      </GradientBox>
    </TouchableOpacity>
  );
};

export const SwitchRow: React.FC<{
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
}> = ({ title, subtitle, value, onValueChange }) => {
  const { darkMode, colors } = useThemeUI();
  return (
    <View style={[styles.switchRow, { borderBottomColor: colors.line }]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[styles.switchTitle, { color: colors.ink }]}>{title}</Text>
        {subtitle ? <Text style={[styles.switchSub, { color: colors.muted }]}>{subtitle}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: darkMode ? '#334155' : '#d6d6cf', true: colors.primary }}
        thumbColor="#ffffff"
      />
    </View>
  );
};

export const SectionLabel: React.FC<{ text: string; style?: StyleProp<ViewStyle> }> = ({ text, style }) => {
  const { colors } = useThemeUI();
  return (
    <View style={[{ marginTop: 18, marginBottom: 8, paddingHorizontal: 2 }, style]}>
      <Text style={[styles.sectionLabel, { color: colors.muted }]}>{text.toUpperCase()}</Text>
    </View>
  );
};

export const ToastBanner: React.FC<{ message: string | null }> = ({ message }) => {
  if (!message) return null;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={styles.toastBox}>
        <Text style={styles.toastText}>{message}</Text>
      </View>
    </View>
  );
};

export const ImagePreviewModal: React.FC<{ uri: string | null; onClose: () => void }> = ({ uri, onClose }) => (
  <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose}>
    <TouchableOpacity activeOpacity={1} onPress={onClose} style={styles.modalBg}>
      {uri ? <Image source={{ uri }} style={styles.modalImg} resizeMode="contain" /> : null}
      <Text style={styles.modalHint}>Tap anywhere to close</Text>
    </TouchableOpacity>
  </Modal>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#1f2d5a',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  tag: {
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  tagText: {
    fontFamily: FONTS.sansSemiBold,
    fontSize: 11.5,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ghostBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e7f1',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnText: {
    color: '#34405e',
    fontFamily: FONTS.sansSemiBold,
    textAlign: 'center',
    includeFontPadding: false,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontFamily: FONTS.sansSemiBold,
    textAlign: 'center',
    includeFontPadding: false,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f4f4f0',
  },
  switchTitle: {
    color: COLORS.ink,
    fontFamily: FONTS.sansSemiBold,
    fontSize: 14,
  },
  switchSub: {
    color: COLORS.muted,
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    marginTop: 2,
  },
  sectionLabel: {
    fontFamily: FONTS.sansBold,
    fontSize: 11.5,
    letterSpacing: 1.1,
    color: '#9ca3af',
  },
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 94,
    alignItems: 'center',
    zIndex: 100,
  },
  toastBox: {
    backgroundColor: COLORS.inkDark,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    elevation: 8,
  },
  toastText: {
    color: '#ffffff',
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    textAlign: 'center',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalImg: {
    width: '100%',
    height: '78%',
    borderRadius: 14,
  },
  modalHint: {
    color: '#cbd5e1',
    fontFamily: FONTS.sansMedium,
    marginTop: 14,
    fontSize: 13,
  },
});
