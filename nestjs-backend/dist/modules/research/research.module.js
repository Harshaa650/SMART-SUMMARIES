"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResearchModule = void 0;
const common_1 = require("@nestjs/common");
const research_controller_1 = require("./research.controller");
const research_service_1 = require("./research.service");
const fastapi_client_1 = require("../../integrations/fastapi.client");
const supabase_client_1 = require("../../integrations/supabase.client");
const config_1 = require("@nestjs/config");
let ResearchModule = class ResearchModule {
};
exports.ResearchModule = ResearchModule;
exports.ResearchModule = ResearchModule = __decorate([
    (0, common_1.Module)({
        imports: [config_1.ConfigModule],
        controllers: [research_controller_1.ResearchController],
        providers: [research_service_1.ResearchService, fastapi_client_1.FastApiClientService, supabase_client_1.SupabaseClientService],
        exports: [research_service_1.ResearchService],
    })
], ResearchModule);
//# sourceMappingURL=research.module.js.map