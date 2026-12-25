package cn.edu.campus.food.account;

/** Future authentication must supply the identity here, never from an untrusted request userId. */
public interface CurrentUser {
    long id();
}
