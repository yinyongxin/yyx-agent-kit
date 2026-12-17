/** 全局身份用户（由我们定义，官方认证包只认这个形状）。
 *
 * 单租户部署：User 不再持有 tenantId；用户角色由 UserRole + Role 关联查询（部署级角色）。
 */
export interface User {
  id: string;
  email: string | null;
  displayName: string | null;
  status: string;
  /** 当前 Bearer JWT 对应的服务端会话 id（JwtAuth 注入） */
  sessionId?: string;
}
