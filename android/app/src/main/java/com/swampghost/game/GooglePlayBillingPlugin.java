package com.swampghost.game;

import android.app.Activity;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Native Capacitor bridge for Google Play Billing Library v7.1.1 (Android only).
 *
 * Security design:
 * - Real-money prices are queried live from Google Play Store (never hardcoded).
 * - Purchases are NEVER auto-consumed on client callback; the web/game layer must
 *   verify the purchaseToken with the Swamp Ghost server first, and only call
 *   consumePurchase() after server verification succeeds.
 */
@CapacitorPlugin(name = "GooglePlayBilling")
public class GooglePlayBillingPlugin extends Plugin implements PurchasesUpdatedListener {
    private static final String BILLING_LIBRARY_VERSION = "7.1.1";

    private BillingClient billingClient;
    private final Map<String, ProductDetails> cachedProducts = new ConcurrentHashMap<>();
    private final Object callLock = new Object();
    @Nullable
    private PluginCall pendingLaunchCall;

    @Override
    public void load() {
        super.load();
        PendingPurchasesParams pendingParams = PendingPurchasesParams.newBuilder()
            .enableOneTimeProducts()
            .build();

        billingClient = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(pendingParams)
            .build();
    }

    @Override
    protected void handleOnDestroy() {
        if (billingClient != null && billingClient.isReady()) {
            billingClient.endConnection();
        }
        super.handleOnDestroy();
    }

    private void ensureConnected(@NonNull final Runnable onReady, @NonNull final ConnectionErrorCallback onError) {
        if (billingClient == null) {
            onError.onError(BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE, "BillingClient not initialized");
            return;
        }
        if (billingClient.isReady()) {
            onReady.run();
            return;
        }
        billingClient.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(@NonNull BillingResult billingResult) {
                if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    onReady.run();
                } else {
                    onError.onError(billingResult.getResponseCode(), billingResult.getDebugMessage());
                }
            }

            @Override
            public void onBillingServiceDisconnected() {
                // Next method invocation will automatically call startConnection()
            }
        });
    }

    private interface ConnectionErrorCallback {
        void onError(int responseCode, String debugMessage);
    }

    @PluginMethod
    public void getBillingAvailability(final PluginCall call) {
        ensureConnected(
            () -> {
                JSObject ret = new JSObject();
                ret.put("available", true);
                ret.put("billingLibraryVersion", BILLING_LIBRARY_VERSION);
                ret.put("packageName", getContext().getPackageName());
                call.resolve(ret);
            },
            (code, msg) -> {
                JSObject ret = new JSObject();
                ret.put("available", false);
                ret.put("billingLibraryVersion", BILLING_LIBRARY_VERSION);
                ret.put("packageName", getContext().getPackageName());
                ret.put("reason", msg != null ? msg : ("Billing unavailable (" + code + ")"));
                call.resolve(ret);
            }
        );
    }

    @PluginMethod
    public void queryProducts(final PluginCall call) {
        JSArray idsArray = call.getArray("productIds");
        if (idsArray == null || idsArray.length() == 0) {
            JSObject empty = new JSObject();
            empty.put("products", new JSArray());
            call.resolve(empty);
            return;
        }

        final List<QueryProductDetailsParams.Product> productList = new ArrayList<>();
        try {
            for (int i = 0; i < idsArray.length(); i++) {
                String productId = idsArray.getString(i);
                if (productId != null && !productId.trim().isEmpty()) {
                    productList.add(
                        QueryProductDetailsParams.Product.newBuilder()
                            .setProductId(productId.trim())
                            .setProductType(BillingClient.ProductType.INAPP)
                            .build()
                    );
                }
            }
        } catch (Exception ex) {
            call.reject("Invalid productIds argument", ex);
            return;
        }

        if (productList.isEmpty()) {
            JSObject empty = new JSObject();
            empty.put("products", new JSArray());
            call.resolve(empty);
            return;
        }

        ensureConnected(
            () -> {
                QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(productList)
                    .build();

                billingClient.queryProductDetailsAsync(params, (billingResult, productDetailsList) -> {
                    if (billingResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                        JSObject err = new JSObject();
                        err.put("products", new JSArray());
                        err.put("responseCode", billingResult.getResponseCode());
                        err.put("debugMessage", billingResult.getDebugMessage());
                        call.resolve(err);
                        return;
                    }

                    JSArray out = new JSArray();
                    if (productDetailsList != null) {
                        for (ProductDetails details : productDetailsList) {
                            cachedProducts.put(details.getProductId(), details);
                            JSObject item = new JSObject();
                            item.put("productId", details.getProductId());
                            item.put("title", details.getTitle());
                            item.put("description", details.getDescription());
                            ProductDetails.OneTimePurchaseOfferDetails offer = details.getOneTimePurchaseOfferDetails();
                            if (offer != null) {
                                item.put("formattedPrice", offer.getFormattedPrice());
                                item.put("priceCurrencyCode", offer.getPriceCurrencyCode());
                                item.put("priceAmountMicros", offer.getPriceAmountMicros());
                            }
                            out.put(item);
                        }
                    }

                    JSObject ret = new JSObject();
                    ret.put("products", out);
                    call.resolve(ret);
                });
            },
            (code, msg) -> {
                JSObject ret = new JSObject();
                ret.put("products", new JSArray());
                ret.put("responseCode", code);
                ret.put("debugMessage", msg);
                call.resolve(ret);
            }
        );
    }

    @PluginMethod
    public void launchPurchase(final PluginCall call) {
        final String productId = call.getString("productId");
        final String obfuscatedAccountId = call.getString("obfuscatedAccountId");
        if (productId == null || productId.trim().isEmpty()) {
            resolveLaunchOutcome(call, "error", BillingClient.BillingResponseCode.DEVELOPER_ERROR, "Missing productId", null);
            return;
        }

        final Activity activity = getActivity();
        if (activity == null) {
            resolveLaunchOutcome(call, "error", BillingClient.BillingResponseCode.ERROR, "Activity unavailable", null);
            return;
        }

        synchronized (callLock) {
            if (pendingLaunchCall != null) {
                resolveLaunchOutcome(call, "error", BillingClient.BillingResponseCode.DEVELOPER_ERROR, "Another purchase is already in progress", null);
                return;
            }
            pendingLaunchCall = call;
        }

        ensureConnected(
            () -> {
                ProductDetails cached = cachedProducts.get(productId.trim());
                if (cached != null) {
                    launchFlowWithProduct(activity, cached, obfuscatedAccountId);
                    return;
                }

                QueryProductDetailsParams.Product prod = QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(productId.trim())
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();
                QueryProductDetailsParams params = QueryProductDetailsParams.newBuilder()
                    .setProductList(Collections.singletonList(prod))
                    .build();

                billingClient.queryProductDetailsAsync(params, (result, detailsList) -> {
                    if (result.getResponseCode() != BillingClient.BillingResponseCode.OK
                        || detailsList == null
                        || detailsList.isEmpty()) {
                        finishPendingLaunch("error", result.getResponseCode(), "Product not found in Google Play Console", null);
                        return;
                    }
                    ProductDetails details = detailsList.get(0);
                    cachedProducts.put(details.getProductId(), details);
                    launchFlowWithProduct(activity, details, obfuscatedAccountId);
                });
            },
            (code, msg) -> finishPendingLaunch("error", code, msg, null)
        );
    }

    private void launchFlowWithProduct(
        @NonNull Activity activity,
        @NonNull ProductDetails details,
        @Nullable String obfuscatedAccountId
    ) {
        activity.runOnUiThread(() -> {
            BillingFlowParams.ProductDetailsParams productParams =
                BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(details)
                    .build();

            BillingFlowParams.Builder flowBuilder = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(productParams));

            if (obfuscatedAccountId != null && !obfuscatedAccountId.trim().isEmpty()) {
                flowBuilder.setObfuscatedAccountId(obfuscatedAccountId.trim());
            }

            BillingResult launchResult = billingClient.launchBillingFlow(activity, flowBuilder.build());
            if (launchResult.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                String outcome =
                    launchResult.getResponseCode() == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED
                        ? "already_owned"
                        : (launchResult.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED
                            ? "canceled"
                            : "error");
                finishPendingLaunch(outcome, launchResult.getResponseCode(), launchResult.getDebugMessage(), null);
            }
        });
    }

    @Override
    public void onPurchasesUpdated(@NonNull BillingResult billingResult, @Nullable List<Purchase> purchases) {
        int code = billingResult.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK && purchases != null && !purchases.isEmpty()) {
            Purchase first = purchases.get(0);
            String outcome =
                first.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "purchased";
            finishPendingLaunch(outcome, code, billingResult.getDebugMessage(), serializePurchase(first));
            return;
        }
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
            finishPendingLaunch("canceled", code, billingResult.getDebugMessage(), null);
            return;
        }
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            finishPendingLaunch("already_owned", code, billingResult.getDebugMessage(), null);
            return;
        }
        finishPendingLaunch("error", code, billingResult.getDebugMessage(), null);
    }

    @PluginMethod
    public void queryPurchases(final PluginCall call) {
        ensureConnected(
            () -> {
                QueryPurchasesParams params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build();

                billingClient.queryPurchasesAsync(params, (billingResult, purchasesList) -> {
                    JSArray out = new JSArray();
                    if (billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK && purchasesList != null) {
                        for (Purchase p : purchasesList) {
                            out.put(serializePurchase(p));
                        }
                    }
                    JSObject ret = new JSObject();
                    ret.put("purchases", out);
                    ret.put("responseCode", billingResult.getResponseCode());
                    call.resolve(ret);
                });
            },
            (code, msg) -> {
                JSObject ret = new JSObject();
                ret.put("purchases", new JSArray());
                ret.put("responseCode", code);
                ret.put("debugMessage", msg);
                call.resolve(ret);
            }
        );
    }

    @PluginMethod
    public void consumePurchase(final PluginCall call) {
        final String purchaseToken = call.getString("purchaseToken");
        if (purchaseToken == null || purchaseToken.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("consumed", false);
            ret.put("responseCode", BillingClient.BillingResponseCode.DEVELOPER_ERROR);
            call.resolve(ret);
            return;
        }

        ensureConnected(
            () -> {
                ConsumeParams consumeParams = ConsumeParams.newBuilder()
                    .setPurchaseToken(purchaseToken.trim())
                    .build();

                billingClient.consumeAsync(consumeParams, (billingResult, outToken) -> {
                    JSObject ret = new JSObject();
                    ret.put("consumed", billingResult.getResponseCode() == BillingClient.BillingResponseCode.OK);
                    ret.put("responseCode", billingResult.getResponseCode());
                    call.resolve(ret);
                });
            },
            (code, msg) -> {
                JSObject ret = new JSObject();
                ret.put("consumed", false);
                ret.put("responseCode", code);
                call.resolve(ret);
            }
        );
    }

    private JSObject serializePurchase(@NonNull Purchase purchase) {
        JSObject obj = new JSObject();
        List<String> products = purchase.getProducts();
        obj.put("productId", products.isEmpty() ? "" : products.get(0));
        obj.put("purchaseToken", purchase.getPurchaseToken());
        if (purchase.getOrderId() != null) {
            obj.put("orderId", purchase.getOrderId());
        }
        obj.put("purchaseTimeMs", purchase.getPurchaseTime());
        String stateStr = "UNSPECIFIED";
        if (purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
            stateStr = "PURCHASED";
        } else if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
            stateStr = "PENDING";
        }
        obj.put("purchaseState", stateStr);
        obj.put("acknowledged", purchase.isAcknowledged());
        obj.put("packageName", purchase.getPackageName());
        return obj;
    }

    private void finishPendingLaunch(
        @NonNull String outcome,
        int responseCode,
        @Nullable String debugMessage,
        @Nullable JSObject purchaseObj
    ) {
        PluginCall callToResolve;
        synchronized (callLock) {
            callToResolve = pendingLaunchCall;
            pendingLaunchCall = null;
        }
        if (callToResolve != null) {
            resolveLaunchOutcome(callToResolve, outcome, responseCode, debugMessage, purchaseObj);
        }
    }

    private void resolveLaunchOutcome(
        @NonNull PluginCall call,
        @NonNull String outcome,
        int responseCode,
        @Nullable String debugMessage,
        @Nullable JSObject purchaseObj
    ) {
        JSObject ret = new JSObject();
        ret.put("outcome", outcome);
        ret.put("responseCode", responseCode);
        if (debugMessage != null) {
            ret.put("debugMessage", debugMessage);
        }
        if (purchaseObj != null) {
            ret.put("purchase", purchaseObj);
        }
        call.resolve(ret);
    }
}
