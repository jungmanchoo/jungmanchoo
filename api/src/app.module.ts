import { type MiddlewareConsumer, Module, type NestModule, StandardSchemaValidationPipe } from "@nestjs/common";
import { APP_FILTER, APP_PIPE } from "@nestjs/core";
import { AuthController } from "./auth/auth.controller.js";
import { Sessions } from "./auth/sessions.js";
import { CartController } from "./cart/cart.controller.js";
import { Guests } from "./cart/guests.js";
import { Db } from "./db.js";
import { Env, readEnv } from "./env.js";
import { ErrorFilter } from "./error.filter.js";
import { HealthController } from "./health.controller.js";
import { jsonOnly } from "./json-only.js";
import { LagController } from "./lag/lag.controller.js";
import { MeController } from "./me/me.controller.js";
import { MemoriesController } from "./me/memories.controller.js";
import { OpsReturnsController } from "./ops/ops-returns.controller.js";
import { OpsController } from "./ops/ops.controller.js";
import { OrdersController } from "./orders/orders.controller.js";
import { RepairShopsController } from "./orders/repair-shops.controller.js";
import { ShipmentsController } from "./orders/shipments.controller.js";
import { ProductsController } from "./products/products.controller.js";
import { ReturnsController } from "./returns/returns.controller.js";
import { ReviewsController } from "./reviews/reviews.controller.js";
import { SearchesController } from "./searches/searches.controller.js";
import { SellerProductsController } from "./seller/seller-products.controller.js";
import { SellerReturnsController } from "./seller/seller-returns.controller.js";
import { SellerShipmentsController } from "./seller/seller-shipments.controller.js";
import { ShopController } from "./seller/shop.controller.js";
import { WishesController } from "./wishes/wishes.controller.js";

@Module({
  controllers: [HealthController, AuthController, MeController, MemoriesController, ProductsController, WishesController, CartController, OrdersController, RepairShopsController, ShipmentsController, ReturnsController, ReviewsController, SearchesController, LagController, ShopController, SellerProductsController, SellerShipmentsController, SellerReturnsController, OpsController, OpsReturnsController],
  providers: [
    { provide: APP_FILTER, useClass: ErrorFilter },
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: Env, useFactory: () => readEnv(process.env) },
    Db,
    Sessions,
    Guests,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(jsonOnly).forRoutes("{*path}");
  }
}
