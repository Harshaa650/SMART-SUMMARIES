"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BriefController = void 0;
const common_1 = require("@nestjs/common");
const brief_service_1 = require("./brief.service");
let BriefController = class BriefController {
    constructor(briefService) {
        this.briefService = briefService;
    }
    async generateBrief(body, apiKey) {
        return this.briefService.generateBrief({ ...body, apiKey });
    }
    async getLatestBrief(contextType, contextId) {
        return this.briefService.getLatestBrief(contextType, contextId);
    }
    async getBriefHistory(contextType, contextId) {
        return this.briefService.getBriefHistory(contextType, contextId);
    }
    async shareBrief(briefId, body) {
        return this.briefService.shareBrief(briefId, body.expiresInHours);
    }
    async pushToCRM(briefId, body) {
        return this.briefService.pushToCRM(briefId, body.crmType);
    }
    async listTemplates(contextType) {
        return this.briefService.listTemplates(contextType);
    }
    async getTemplate(templateId) {
        return this.briefService.getTemplate(templateId);
    }
    async createTemplate(body) {
        return this.briefService.createTemplate(body);
    }
    async updateTemplate(templateId, body) {
        return this.briefService.updateTemplate(templateId, body);
    }
    async deleteTemplate(templateId) {
        return this.briefService.deleteTemplate(templateId);
    }
    async submitFeedback(body) {
        return this.briefService.submitFeedback(body);
    }
    async getFeedbackDashboard(orgId, templateId) {
        return this.briefService.getFeedbackDashboard(orgId, templateId);
    }
};
exports.BriefController = BriefController;
__decorate([
    (0, common_1.Post)('briefs/generate'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Headers)('x-api-key')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "generateBrief", null);
__decorate([
    (0, common_1.Get)('briefs/latest'),
    __param(0, (0, common_1.Query)('contextType')),
    __param(1, (0, common_1.Query)('contextId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "getLatestBrief", null);
__decorate([
    (0, common_1.Get)('briefs/history'),
    __param(0, (0, common_1.Query)('contextType')),
    __param(1, (0, common_1.Query)('contextId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "getBriefHistory", null);
__decorate([
    (0, common_1.Post)('briefs/:briefId/share'),
    __param(0, (0, common_1.Param)('briefId')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "shareBrief", null);
__decorate([
    (0, common_1.Post)('briefs/:briefId/crm-push'),
    __param(0, (0, common_1.Param)('briefId')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "pushToCRM", null);
__decorate([
    (0, common_1.Get)('templates'),
    __param(0, (0, common_1.Query)('contextType')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "listTemplates", null);
__decorate([
    (0, common_1.Get)('templates/:templateId'),
    __param(0, (0, common_1.Param)('templateId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "getTemplate", null);
__decorate([
    (0, common_1.Post)('templates'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "createTemplate", null);
__decorate([
    (0, common_1.Put)('templates/:templateId'),
    __param(0, (0, common_1.Param)('templateId')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "updateTemplate", null);
__decorate([
    (0, common_1.Delete)('templates/:templateId'),
    __param(0, (0, common_1.Param)('templateId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "deleteTemplate", null);
__decorate([
    (0, common_1.Post)('feedback'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "submitFeedback", null);
__decorate([
    (0, common_1.Get)('feedback/dashboard'),
    __param(0, (0, common_1.Query)('orgId')),
    __param(1, (0, common_1.Query)('templateId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], BriefController.prototype, "getFeedbackDashboard", null);
exports.BriefController = BriefController = __decorate([
    (0, common_1.Controller)('api/v1'),
    __metadata("design:paramtypes", [brief_service_1.BriefService])
], BriefController);
//# sourceMappingURL=brief.controller.js.map