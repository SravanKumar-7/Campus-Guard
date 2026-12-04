# Preserve CampusGuard native modules and React Native reflection
-keep class edu.vits.campusguard.** { *; }
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
}
-keepclassmembers class * {
    @com.facebook.react.uimanager.annotations.ReactProp <methods>;
}
-keep class com.horcrux.svg.** { *; }
